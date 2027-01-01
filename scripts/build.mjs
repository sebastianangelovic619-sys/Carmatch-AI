import {
  mkdir,
  copyFile,
  writeFile,
  readFile
} from "node:fs/promises";

import vm from "node:vm";

// Public assets only.
const assets = [
  "index.html",
  "style.css",
  "app.js",
  "languages.js",
  "mark.svg",
  "profile.svg",
  "vendor/supabase-2.121.0.js",
  "vendor/SUPABASE-LICENSE.txt"
];

await mkdir("public/vendor", {
  recursive: true
});

await Promise.all(
  assets.map(name =>
    copyFile(name, "public/" + name)
  )
);

const window = {};

vm.runInNewContext(
  await readFile("config.js", "utf8"),
  { window },
  { timeout: 200 }
);

const config = window.CARMATCH_CONFIG;
const env = process.env;

const url = (
  env.SUPABASE_URL ||
  config.supabaseUrl
).replace(/\/+$/, "");

const key =
  env.SUPABASE_PUBLISHABLE_KEY ||
  env.SUPABASE_ANON_KEY ||
  (
    url === config.supabaseUrl
      ? config.supabasePublishableKey
      : ""
  );

const parsed = new URL(url);

if (
  parsed.protocol !== "https:" ||
  parsed.origin !== url ||
  parsed.port ||
  parsed.username ||
  parsed.password
) {
  throw new Error("Invalid SUPABASE_URL");
}

let publishable =
  /^sb_publishable_[a-zA-Z0-9_-]+$/.test(key);

if (
  !publishable &&
  key.split(".").length === 3
) {
  const payload = JSON.parse(
    Buffer.from(
      key.split(".")[1],
      "base64url"
    ).toString("utf8")
  );

  publishable = payload.role === "anon";
}

if (!publishable) {
  throw new Error(
    "Set a Supabase publishable or legacy anon key. Server credentials must never be published."
  );
}

const client = {
  apiEndpoint: "/api/search",
  supabaseUrl: url,
  supabasePublishableKey: key
};

await writeFile(
  "public/config.js",
  "window.CARMATCH_CONFIG = " +
    JSON.stringify(client) +
    ";\n"
);

const html = await readFile(
  "public/index.html",
  "utf8"
);

for (
  const [, ref] of html.matchAll(
    /<(?:script|img|link)\b[^>]*?\b(?:src|href)="([^"]+)"/gi
  )
) {
  const url = new URL(
    ref,
    "https://local.invalid/"
  );

  if (
    url.origin !== "https://local.invalid"
  ) {
    continue;
  }

  const path = url.pathname.slice(1);

  if (
    ![...assets, "config.js"].includes(path) ||
    !(await readFile("public/" + path)).length
  ) {
    throw new Error(
      "Missing public asset: " + path
    );
  }
}

console.log(
  "CARMATCH AI v92 · public assets verified"
);