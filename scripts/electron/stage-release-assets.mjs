#!/usr/bin/env node

/**
 * 从 electron-builder 产出目录暂存 updater 资产（对齐 ember_pc stage-release-assets）。
 *
 * 差异：本仓使用 electron-builder，不会像 Forge MakerZIP 那样自动写 RELEASES.json，
 * 因此 macOS 在 staging 阶段按 zip 生成 Squirrel.Mac JSON feed。
 */

import {
  copyFileSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import {
  DEFAULT_UPDATE_BASE_URL,
  TARGET_TO_FEED,
  UPDATE_PRODUCT_PREFIX,
} from "./update-feed-core.mjs";
import { PRODUCT_DISPLAY_NAME } from "./productIdentity.mjs";

const HOST_TO_TARGET = {
  "darwin:arm64": "aarch64-apple-darwin",
  "darwin:x64": "x86_64-apple-darwin",
  "win32:x64": "x86_64-pc-windows-msvc",
};

const TARGETS = {
  "aarch64-apple-darwin": {
    archLabel: "aarch64",
    builderArchLabel: "arm64",
    installerExtensions: [".dmg"],
    archiveExtensions: [".zip"],
    metadataNames: ["RELEASES.json"],
    canSynthesizeMetadata: true,
  },
  "x86_64-apple-darwin": {
    archLabel: "x64",
    builderArchLabel: "x64",
    installerExtensions: [".dmg"],
    archiveExtensions: [".zip"],
    metadataNames: ["RELEASES.json"],
    canSynthesizeMetadata: true,
  },
  "x86_64-pc-windows-msvc": {
    archLabel: "x64",
    builderArchLabel: "x64",
    installerExtensions: [".exe"],
    installerBasenameIncludes: ["setup"],
    archiveExtensions: [".nupkg"],
    metadataNames: ["RELEASES"],
    canSynthesizeMetadata: false,
  },
};

function parseArgs(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    const item = argv[index];
    if (!item.startsWith("--")) {
      continue;
    }
    const key = item.slice(2);
    const next = argv[index + 1];
    if (!next || next.startsWith("--")) {
      args[key] = "true";
      continue;
    }
    args[key] = next;
    index += 1;
  }
  return args;
}

function normalizeVersion(value) {
  const version = String(value || "")
    .trim()
    .replace(/^v/, "");
  if (!version) {
    throw new Error("version is required");
  }
  return version;
}

function resolveDefaultTargetTriple() {
  const hostKey = `${process.platform}:${process.arch}`;
  const targetTriple = HOST_TO_TARGET[hostKey];
  if (!targetTriple) {
    throw new Error(
      `无法从当前主机推断 target triple（${hostKey}），请显式传入 --target-triple`,
    );
  }
  return targetTriple;
}

function resolveDefaultVersion() {
  const packageJsonPath = path.resolve("electron/package.json");
  const packageJson = JSON.parse(readFileSync(packageJsonPath, "utf8"));
  const version = String(packageJson.version || "").trim();
  if (!version) {
    throw new Error(
      "version is required：请传入 --version，或设置 RELEASE_TAG / GITHUB_REF_NAME",
    );
  }
  return version;
}

function walkFiles(root) {
  const result = [];
  const stack = [root];
  while (stack.length > 0) {
    const current = stack.pop();
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const filePath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        // electron-builder 的 mac 解压目录 / win-unpacked 不参与 staging
        if (
          entry.name.endsWith(".app") ||
          entry.name === "mac" ||
          entry.name === "mac-arm64" ||
          entry.name === "win-unpacked" ||
          entry.name === "linux-unpacked"
        ) {
          continue;
        }
        stack.push(filePath);
      } else if (entry.isFile()) {
        result.push(filePath);
      }
    }
  }
  return result.sort();
}

function isAllowedMetadataAsset(filePath, spec) {
  return spec.metadataNames.includes(path.basename(filePath));
}

function scoreByNameAndPath(filePath, spec, extensions) {
  const basename = path.basename(filePath).toLowerCase();
  if (!extensions.some((extension) => basename.endsWith(extension))) {
    return 0;
  }
  if (
    extensions === spec.installerExtensions &&
    Array.isArray(spec.installerBasenameIncludes) &&
    spec.installerBasenameIncludes.length > 0 &&
    !spec.installerBasenameIncludes.some((needle) =>
      basename.includes(needle.toLowerCase()),
    )
  ) {
    return 0;
  }
  // Windows：优先 Squirrel Setup，避免误选 NSIS
  if (
    extensions === spec.installerExtensions &&
    basename.endsWith(".exe") &&
    !basename.includes("setup") &&
    basename.includes("nsis")
  ) {
    return 0;
  }
  const normalizedPath = filePath.replace(/\\/g, "/").toLowerCase();
  let score = 1;
  if (basename.includes(spec.archLabel)) {
    score += 3;
  }
  if (basename.includes(spec.builderArchLabel)) {
    score += 3;
  }
  if (basename.includes(PRODUCT_DISPLAY_NAME.toLowerCase())) {
    score += 5;
  }
  if (basename.includes("wecollect") || basename.includes("we-mp-rss")) {
    score += 2;
  }
  if (normalizedPath.includes(`-${spec.builderArchLabel}`)) {
    score += 2;
  }
  if (basename.includes("setup")) {
    score += 2;
  }
  if (basename.includes("full.nupkg") || basename.endsWith("-full.nupkg")) {
    score += 2;
  }
  if (basename.includes("delta.nupkg")) {
    score -= 1;
  }
  if (basename.includes("universal")) {
    score -= 1;
  }
  // 跳过 electron-updater 遗留产物（已由 assert 拦截，这里再降权）
  if (basename.includes("blockmap") || basename.startsWith("latest")) {
    score = 0;
  }
  return score;
}

function describeCandidateFiles(files, spec) {
  const extensions = [
    ...spec.installerExtensions,
    ...spec.archiveExtensions,
    ...spec.metadataNames,
    ".dmg",
    ".exe",
    ".nupkg",
    ".zip",
    "RELEASES",
    "RELEASES.json",
  ];
  const seen = new Set();
  return files
    .filter((filePath) => {
      const basename = path.basename(filePath);
      const normalized = basename.toLowerCase();
      return extensions.some((extension) => {
        if (extension.startsWith(".")) {
          return normalized.endsWith(extension);
        }
        return basename === extension;
      });
    })
    .map((filePath) => path.relative(process.cwd(), filePath))
    .filter((filePath) => {
      if (seen.has(filePath)) {
        return false;
      }
      seen.add(filePath);
      return true;
    })
    .sort();
}

function selectAsset(files, spec, extensions, label) {
  const selected = files
    .map((filePath) => ({
      filePath,
      score: scoreByNameAndPath(filePath, spec, extensions),
    }))
    .filter((item) => item.score > 0)
    .sort(
      (left, right) =>
        right.score - left.score || left.filePath.localeCompare(right.filePath),
    )[0]?.filePath;
  if (!selected) {
    const candidates = describeCandidateFiles(files, spec);
    const candidateSummary =
      candidates.length > 0
        ? ` Candidate files: ${candidates.join(", ")}`
        : " No installer, archive, or updater metadata candidates were present.";
    throw new Error(
      `no ${label} asset found under electron-builder output.${candidateSummary}`,
    );
  }
  return selected;
}

/** electron-builder 旁路文件：不进 staging，也不因存在于 dist 而失败。 */
function isBuilderSideEffectAsset(filePath) {
  const basename = path.basename(filePath);
  return (
    /\.blockmap$/i.test(basename) ||
    /^latest(?:-mac|-linux)?\.yml$/i.test(basename)
  );
}

/** 真正禁止的遗留 updater 资产（不得出现在 dist，也不得入库）。 */
function isForbiddenLegacyUpdaterAsset(filePath) {
  const basename = path.basename(filePath);
  return /(?:\.app\.tar\.gz|\.sig|latest\.json)$/i.test(basename);
}

function assertNoForbiddenLegacyUpdaterAssets(files) {
  const retiredAssets = files.filter((filePath) =>
    isForbiddenLegacyUpdaterAsset(filePath),
  );
  if (retiredAssets.length > 0) {
    throw new Error(
      `legacy updater assets are not allowed in Electron release staging: ${retiredAssets.join(", ")}`,
    );
  }
}

function filterStagingSourceFiles(files) {
  return files.filter(
    (filePath) =>
      !isBuilderSideEffectAsset(filePath) &&
      !isForbiddenLegacyUpdaterAsset(filePath),
  );
}

function assertNoLocalMacUpdateManifest(filePath) {
  if (path.basename(filePath) !== "RELEASES.json") {
    return;
  }

  const manifest = JSON.parse(readFileSync(filePath, "utf8"));
  const releases = Array.isArray(manifest.releases) ? manifest.releases : [];
  const localUrls = releases
    .map((release) => release?.updateTo?.url)
    .filter((url) => typeof url === "string")
    .filter((url) =>
      /^https?:\/\/(?:127\.0\.0\.1|localhost)(?::|\/)/i.test(url),
    );
  if (localUrls.length > 0) {
    throw new Error(
      `local Electron updater feed URLs are not allowed in release staging: ${localUrls.join(", ")}`,
    );
  }
}

function buildMacReleasesManifest({
  version,
  zipBasename,
  feed,
  updatesBaseUrl,
  productPrefix,
  notes = "",
}) {
  const base = updatesBaseUrl.replace(/\/+$/, "");
  const url = `${base}/${productPrefix}/stable/${feed}/${zipBasename}`;
  return {
    currentRelease: version,
    releases: [
      {
        version,
        updateTo: {
          version,
          pub_date: new Date().toISOString(),
          notes,
          name: version,
          url,
        },
      },
    ],
  };
}

function ensureMacReleasesJson({
  stagingDir,
  version,
  zipBasename,
  targetTriple,
  updatesBaseUrl,
  productPrefix,
}) {
  const feed = TARGET_TO_FEED[targetTriple];
  if (!feed) {
    throw new Error(`unsupported target for RELEASES.json: ${targetTriple}`);
  }
  const destination = path.join(stagingDir, "RELEASES.json");
  const manifest = buildMacReleasesManifest({
    version,
    zipBasename,
    feed,
    updatesBaseUrl,
    productPrefix,
  });
  writeFileSync(destination, `${JSON.stringify(manifest, null, 2)}\n`);
  assertNoLocalMacUpdateManifest(destination);
  return destination;
}

function stageElectronReleaseAssets({
  distDir,
  forgeDir,
  outDir,
  targetTriple,
  version,
  updatesBaseUrl = DEFAULT_UPDATE_BASE_URL,
  productPrefix = UPDATE_PRODUCT_PREFIX,
}) {
  const spec = TARGETS[targetTriple];
  if (!spec) {
    throw new Error(`unsupported target triple: ${targetTriple}`);
  }
  const sourceDir = path.resolve(
    distDir || forgeDir || "electron/dist",
  );
  const stagingDir = path.resolve(
    outDir || path.join("release-assets", targetTriple),
  );
  const normalizedVersion = normalizeVersion(version);

  const sourceStat = statSync(sourceDir, { throwIfNoEntry: false });
  if (!sourceStat?.isDirectory()) {
    throw new Error(`electron-builder 产出目录不存在: ${sourceDir}`);
  }

  const rawFiles = walkFiles(sourceDir);
  assertNoForbiddenLegacyUpdaterAssets(rawFiles);
  const allFiles = filterStagingSourceFiles(rawFiles);
  const skippedSideEffects = rawFiles.filter((filePath) =>
    isBuilderSideEffectAsset(filePath),
  );
  if (skippedSideEffects.length > 0) {
    console.log(
      `[stage] 跳过 electron-builder 旁路文件: ${skippedSideEffects
        .map((filePath) => path.basename(filePath))
        .join(", ")}`,
    );
  }

  const installer = selectAsset(
    allFiles,
    spec,
    spec.installerExtensions,
    `installer for ${targetTriple}`,
  );
  const archive =
    spec.archiveExtensions.length > 0
      ? selectAsset(
          allFiles,
          spec,
          spec.archiveExtensions,
          `updater archive for ${targetTriple}`,
        )
      : null;

  let metadataAssets = allFiles.filter((filePath) =>
    isAllowedMetadataAsset(filePath, spec),
  );

  rmSync(stagingDir, { recursive: true, force: true });
  mkdirSync(stagingDir, { recursive: true });

  const copied = [];
  for (const asset of [installer, archive, ...metadataAssets].filter(Boolean)) {
    const destination = path.join(stagingDir, path.basename(asset));
    copyFileSync(asset, destination);
    copied.push({ destination, source: asset });
  }

  if (metadataAssets.length === 0) {
    if (!spec.canSynthesizeMetadata || !archive) {
      throw new Error(
        `no update metadata asset found under builder output for ${targetTriple}: ${spec.metadataNames.join(", ")}`,
      );
    }
    const synthesized = ensureMacReleasesJson({
      stagingDir,
      version: normalizedVersion,
      zipBasename: path.basename(archive),
      targetTriple,
      updatesBaseUrl,
      productPrefix,
    });
    copied.push({ destination: synthesized, source: "(synthesized)" });
    metadataAssets = [synthesized];
  } else {
    for (const metadataAsset of metadataAssets) {
      const staged = path.join(stagingDir, path.basename(metadataAsset));
      assertNoLocalMacUpdateManifest(staged);
    }
  }

  return copied.sort((left, right) =>
    left.destination.localeCompare(right.destination),
  );
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const targetTriple =
    args["target-triple"] || resolveDefaultTargetTriple();
  const version =
    args.version ||
    process.env.RELEASE_TAG ||
    process.env.GITHUB_REF_NAME ||
    resolveDefaultVersion();
  const copied = stageElectronReleaseAssets({
    distDir: args["dist-dir"] || args["forge-dir"],
    outDir: args["out-dir"] || path.join("release-assets", targetTriple),
    targetTriple,
    version,
    updatesBaseUrl:
      args["updates-base-url"] ||
      process.env.WECOLLECT_UPDATES_BASE_URL ||
      process.env.EMBER_UPDATES_BASE_URL ||
      DEFAULT_UPDATE_BASE_URL,
    productPrefix:
      args.prefix ||
      process.env.WECOLLECT_UPDATE_PRODUCT_PREFIX ||
      UPDATE_PRODUCT_PREFIX,
  });
  console.log("Staged Electron release assets:");
  for (const item of copied) {
    console.log(` - ${path.relative(process.cwd(), item.destination)}`);
  }
}

const isCli =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isCli) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

export {
  buildMacReleasesManifest,
  stageElectronReleaseAssets,
};
