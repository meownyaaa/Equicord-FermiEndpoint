/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export type EndpointField = "apiEndpoint" | "cdnHost" | "gatewayEndpoint" | "mediaProxyEndpoint";

export interface PredefinedServer {
    id: string;
    name: string;
    host: string;
    endpoints?: Partial<Record<EndpointField, string>>;
    apiVersion?: number;
    codeOfConduct?: string;
}

export interface CustomServer {
    id: string;
    name: string;
    type: "simple" | "advanced";
    host?: string;
    apiEndpoint?: string;
    cdnHost?: string;
    gatewayEndpoint?: string;
    mediaProxyEndpoint?: string;
}

export const PREDEFINED_SERVERS: PredefinedServer[] = [
    { id: "spacebar", name: "Spacebar", host: "rory.server.spacebar.chat", codeOfConduct: "https://github.com/spacebarchat/spacebarchat/blob/master/CODE_OF_CONDUCT.md" },
    { id: "harmony", name: "Harmony", host: "harmony.melodychat.org", codeOfConduct: "https://melodychat.org/coc/" },
    {
        id: "itchat",
        name: "ITChat",
        host: "muc.it-voip.4siwi.net:8097",
        endpoints: {
            apiEndpoint: "https://muc.it-voip.4siwi.net:8097/api",
            cdnHost: "https://share.it-voip.4siwi.net:8099",
            gatewayEndpoint: "wss://proxy.it-voip.4siwi.net:8098"
        }
    },
    {
        id: "hazletbar",
        name: "Hazletbar",
        host: "softgaypaws.com",
        endpoints: {
            apiEndpoint: "https://api.softgaypaws.com/api",
            cdnHost: "cdn.softgaypaws.com",
            gatewayEndpoint: "wss://gateway.softgaypaws.com",
            mediaProxyEndpoint: "media.softgaypaws.com"
        }
    },
    {
        id: "fluxer",
        name: "Fluxer",
        host: "fluxer.app",
        apiVersion: 1,
        endpoints: {
            apiEndpoint: "https://web.fluxer.app/api",
            cdnHost: "fluxerusercontent.com",
            gatewayEndpoint: "wss://gateway.fluxer.com",
            mediaProxyEndpoint: "fluxerusercontent.com"
        }
    },
    { id: "discord", name: "Discord", host: "discord.com", endpoints: {} }
];
