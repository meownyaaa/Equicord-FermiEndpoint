/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

interface AltchaChallenge {
    parameters: { cost: number; keyLength: number; keyPrefix: string; nonce: string; salt: string; };
    signature: string;
}

const GATEWAY_OPS = new Set([1, 2, 3, 6, 8, 13, 14, 15, 16, 28]);
const PRESENCE_STATUSES = new Set(["online", "idle", "dnd", "invisible", "offline"]);
const MAX_COUNTER = 200_000;

const fromHex = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], byte => parseInt(byte, 16));
const toHex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");

export const rewriteApiVersion = (url: string, version: number) =>
    url.replace(/^((?:\w+:)?\/\/[^/]+(?:\/api)?)\/v\d+(?=\/)/, `$1/v${version}`);

export function rewriteGatewayUrl(url: string) {
    const parsed = new URL(url);
    parsed.searchParams.set("v", "1");
    parsed.searchParams.delete("compress");
    return parsed.href;
}

async function solveChallenge({ parameters, signature }: AltchaChallenge) {
    const { cost, keyLength, keyPrefix, nonce, salt } = parameters;
    const nonceBytes = fromHex(nonce);
    const saltBytes = fromHex(salt);
    const started = Date.now();

    for (let counter = 0; counter < MAX_COUNTER; counter++) {
        const password = new Uint8Array(nonceBytes.length + 4);
        password.set(nonceBytes);
        new DataView(password.buffer).setUint32(nonceBytes.length, counter);

        const key = await crypto.subtle.importKey("raw", password, "PBKDF2", false, ["deriveBits"]);
        const derivedKey = toHex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: saltBytes, iterations: cost }, key, keyLength * 8));
        if (derivedKey.startsWith(keyPrefix))
            return btoa(JSON.stringify({ challenge: { parameters, signature }, solution: { counter, derivedKey, time: Date.now() - started } }));
    }
}

// fluxer answers a gated request with a proof of work challenge, so ask first and attach the solution
export async function getCaptchaToken(url: string, body: string) {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body });
    if (res.status !== 400) return;
    const { code, altcha_challenge } = await res.json();
    if (code === "CAPTCHA_REQUIRED" && altcha_challenge) return solveChallenge(altcha_challenge);
}

export function fluxerAuthBody(body: string) {
    const { login, email, password, invite_code } = JSON.parse(body);
    return JSON.stringify({ email: email ?? login, password, invite_code });
}

export function fluxerGatewayPayload(data: string) {
    const payload = JSON.parse(data);
    if (payload?.op === 40) return JSON.stringify({ op: 1, d: payload.d?.seq ?? null });
    if (!GATEWAY_OPS.has(payload?.op)) return null;
    if (payload.op !== 2 && payload.op !== 3) return data;

    const presence = payload.op === 2 ? payload.d.presence : payload.d;
    const status = presence && PRESENCE_STATUSES.has(presence.status) ? { status: presence.status, afk: !!presence.afk } : undefined;
    if (payload.op === 3) return status ? JSON.stringify({ op: 3, d: status }) : null;

    const { os, browser, device } = payload.d.properties ?? {};
    return JSON.stringify({ op: 2, d: { token: payload.d.token, properties: { os: os ?? "Windows", browser: browser ?? "Discord Client", device: device ?? "desktop" }, presence: status } });
}

interface FluxerPresence {
    status: string;
    mobile?: boolean;
    custom_status?: { emoji_name?: string; text?: string; };
    user: { id: string; };
}

const toFriendPresence = ({ status, mobile, custom_status, user }: FluxerPresence) => ({
    user_id: user.id,
    status,
    client_status: { [mobile ? "mobile" : "desktop"]: status },
    activities: custom_status ? [{ type: 4, name: "Custom Status", state: custom_status.text, emoji: custom_status.emoji_name ? { name: custom_status.emoji_name } : undefined }] : []
});

const toSession = (session: { mobile?: boolean; }) => ({ ...session, activities: [], client_info: { client: session.mobile ? "mobile" : "desktop", os: "windows", version: 0 } });

// discord keeps these as objects with entries, fluxer sends bare arrays
function fluxerReady(data: string) {
    const payload = JSON.parse(data);
    if (payload.t === "SESSIONS_REPLACE") return JSON.stringify({ ...payload, d: payload.d.map(toSession) });
    if (payload.t !== "READY") return data;

    const { read_states = [], presences = [], user_guild_settings = [], guilds = [], relationships = [], sessions = [], ...rest } = payload.d;
    return JSON.stringify({
        ...payload,
        d: {
            notification_settings: { flags: 0 },
            experiments: [],
            guild_experiments: [],
            connected_accounts: [],
            game_relationships: [],
            friend_suggestion_count: 0,
            private_channels: [],
            users: [],
            ...rest,
            guilds: guilds.map((guild: object) => ({ threads: [], stage_instances: [], guild_scheduled_events: [], stickers: [], emojis: [], roles: [], channels: [], ...guild })),
            read_state: { entries: read_states, version: 0, partial: false },
            user_guild_settings: { entries: user_guild_settings, version: 0, partial: false },
            merged_presences: { friends: presences.map(toFriendPresence), guilds: [] },
            merged_members: guilds.map((guild: { members?: Array<{ user?: { id: string; }; }>; }) => (guild.members ?? []).map(member => ({ ...member, user_id: member.user?.id }))),
            relationships: relationships.map((relationship: { id: string; }) => ({ ...relationship, user_id: relationship.id })),
            sessions: sessions.map(toSession)
        }
    });
}

export function translateFrames(socket: WebSocket) {
    const setter = Object.getOwnPropertyDescriptor(WebSocket.prototype, "onmessage")?.set;
    if (!setter) return;

    const translate = (event: MessageEvent) =>
        typeof event.data === "string" && /"t":"(READY|SESSIONS_REPLACE)"/.test(event.data) ? new MessageEvent("message", { data: fluxerReady(event.data) }) : event;
    const addListener = socket.addEventListener.bind(socket);
    let handler: ((event: MessageEvent) => unknown) | null = null;

    Object.defineProperty(socket, "onmessage", {
        configurable: true,
        get: () => handler,
        set(fn: typeof handler) {
            handler = fn;
            setter.call(socket, fn && ((event: MessageEvent) => fn.call(socket, translate(event))));
        }
    });
    Object.defineProperty(socket, "addEventListener", {
        configurable: true,
        value: (type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) =>
            addListener(type, type === "message" && typeof listener === "function" ? (event: Event) => listener.call(socket, translate(event as MessageEvent)) : listener, options)
    });
}
