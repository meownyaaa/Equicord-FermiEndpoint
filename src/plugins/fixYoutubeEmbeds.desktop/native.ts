/*
 * Vencord, a Discord client mod
 * Copyright (c) 2023 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { RequestHeaderPatchers } from "@main/csp";
import { RendererSettings } from "@main/settings";

RequestHeaderPatchers.push(({ url, resourceType }, headers) => {
    if (url.startsWith("https://www.youtube.com/embed/") && resourceType === "subFrame" && RendererSettings.store.plugins?.FixYoutubeEmbeds?.enabled)
        headers.Referer = "https://media.discordapp.com/";
});
