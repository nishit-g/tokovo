import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { closeBrowser } from "./remotion";
import {
  createRenderServiceError,
  formatRenderServiceError,
  getRenderServiceErrorData,
  toRenderServiceError,
} from "./errors";
import { runRenderDoctor } from "./preflight";
import { findLatestRenderArtifact, renderEpisodeArtifact } from "./render";
import { createPresignedArtifactUrls } from "./storage";
import { repoRoot } from "./constants";
import {
  diffEpisodeCameraPlans,
  explainEpisodeCameraFrame,
  getEpisodeCameraProgramManifests,
  getRegisteredCinematicSubjectSchemas,
} from "video-runner/camera-diagnostics";
import {
  evaluateReferenceRenderPerformance,
  REFERENCE_RELEASE_PERFORMANCE_BUDGET,
} from "./render-performance";

import {
  diagnoseEpisode,
  selectPreviewRange,
  explainEpisodeFrame,
  formatFrameExplanation,
} from "video-runner/authoring-diagnostics";
import { getEpisodeRenderData } from "video-runner/render-data";

const DEFAULT_EPISODE_ID = "v2-creator-series-showcase";

function argValue(flag: string): string | undefined {
  const index = process.argv.indexOf(flag);
  if (index === -1) return undefined;
  const value = process.argv[index + 1];
  if (value === undefined || value.startsWith("--"))
    throw new Error(`${flag} requires a value.`);
  return value;
}

function positional(index: number): string | undefined {
  return process.argv.slice(2)[index];
}

function optionalFrameRange(): [number, number] | undefined {
  const startRaw = argValue("--start-frame");
  const endRaw = argValue("--end-frame");
  if (startRaw === undefined && endRaw === undefined) return undefined;
  if (startRaw === undefined || endRaw === undefined) {
    throw new Error("--start-frame and --end-frame must be supplied together.");
  }
  const startFrame = Number(startRaw);
  const endFrame = Number(endRaw);
  if (
    !Number.isInteger(startFrame) ||
    !Number.isInteger(endFrame) ||
    startFrame < 0 ||
    endFrame < startFrame
  ) {
    throw new Error(`Invalid inclusive frame range "${startRaw}-${endRaw}".`);
  }
  return [startFrame, endFrame];
}

async function runDoctor(): Promise<void> {
  const result = await runRenderDoctor();
  for (const check of result.checks) {
    const prefix = check.ok ? "PASS" : "FAIL";
    console.log(`[render:doctor] ${prefix} ${check.id} - ${check.message}`);
  }
  if (!result.ok) process.exitCode = 1;
}

async function runRender(): Promise<void> {
  const episodeId =
    argValue("--episode") ??
    positional(1) ??
    process.env.EPISODE_ID ??
    DEFAULT_EPISODE_ID;
  const profile =
    (argValue("--profile") as
      | "fast-preview"
      | "review"
      | "release"
      | undefined) ??
    (process.env.PROFILE as
      | "fast-preview"
      | "review"
      | "release"
      | undefined) ??
    "review";
  const jobId =
    argValue("--job") ?? process.env.JOB_ID ?? `manual-${Date.now()}`;
  const cameraPlanId =
    argValue("--camera-plan") ?? process.env.CAMERA_PLAN_ID ?? undefined;
  const frameRange = optionalFrameRange();

  const result = await renderEpisodeArtifact({
    episodeId,
    jobId,
    profile,
    cameraPlanId,
    frameRange,
  });

  console.log(
    JSON.stringify(
      {
        ok: true,
        episodeId,
        profile,
        cameraPlanId: cameraPlanId ?? null,
        frameRange: frameRange ?? null,
        videoPath: result.videoPath,
        posterPath: result.posterPath,
        metadataPath: result.metadataPath,
        artifactStorageProvider: result.metadata.artifact.storageProvider,
        artifactVideoPath: result.metadata.artifact.videoPath,
        artifactPosterPath: result.metadata.artifact.posterPath,
        artifactMetadataPath: result.metadata.artifact.metadataPath,
        artifactLogsPath: result.metadata.artifact.logsPath,
        cameraProgramPath: result.metadata.artifact.cameraProgramPath,
        cameraDiagnosticsPath: result.metadata.artifact.cameraDiagnosticsPath,
        projectionHashesPath: result.metadata.artifact.projectionHashesPath,
        cameraTracePath: result.metadata.artifact.cameraTracePath,
        artifactVideoUrl: result.metadata.artifact.videoUrl ?? null,
        artifactPosterUrl: result.metadata.artifact.posterUrl ?? null,
        artifactMetadataUrl: result.metadata.artifact.metadataUrl ?? null,
      },
      null,
      2,
    ),
  );
}

async function runPreview(): Promise<void> {
  const episodeId =
    argValue("--episode") ?? process.env.EPISODE_ID ?? DEFAULT_EPISODE_ID;
  const { schedule, ir } = diagnoseEpisode(episodeId);
  if (process.argv.includes("--list")) {
    console.log(JSON.stringify(schedule, null, 2));
    return;
  }
  const frameRange = selectPreviewRange(schedule, ir.durationInFrames, {
    scene: argValue("--scene"),
    from: argValue("--from"),
    to: argValue("--to"),
  });
  if (process.argv.includes("--dry-run")) {
    console.log(
      JSON.stringify(
        {
          episodeId,
          frameRange,
          durationInFrames: frameRange[1] - frameRange[0] + 1,
          fps: ir.fps,
        },
        null,
        2,
      ),
    );
    return;
  }
  const result = await renderEpisodeArtifact({
    episodeId,
    jobId: argValue("--job") ?? `preview-${Date.now()}`,
    profile: "fast-preview",
    cameraPlanId: argValue("--camera-plan"),
    frameRange,
    localOnly: true,
    renderData: await getEpisodeRenderData(episodeId),
  });
  console.log(
    JSON.stringify(
      {
        episodeId,
        frameRange,
        videoPath: result.videoPath,
        posterPath: result.posterPath,
        metadataPath: result.metadataPath,
      },
      null,
      2,
    ),
  );
}

async function runInspect(): Promise<void> {
  const episodeId =
    argValue("--episode") ?? process.env.EPISODE_ID ?? DEFAULT_EPISODE_ID;
  const rawFrame = argValue("--frame");
  if (rawFrame === undefined || rawFrame.trim() === "")
    throw new Error("inspect requires --frame <source-frame>.");
  const report = await explainEpisodeFrame({
    episodeId,
    frame: Number(rawFrame),
    cameraPlanId: argValue("--camera-plan"),
    outputId: argValue("--output"),
  });
  const output = process.argv.includes("--json")
    ? JSON.stringify(report, null, 2) + "\n"
    : formatFrameExplanation(report);
  const reportPath = argValue("--report");
  if (reportPath) await fs.writeFile(reportPath, output, "utf8");
  console.log(output);
}

async function runArtifactUrls(): Promise<void> {
  const episodeId =
    argValue("--episode") ??
    positional(1) ??
    process.env.EPISODE_ID ??
    DEFAULT_EPISODE_ID;
  const expiresInRaw =
    argValue("--expires-in") ?? process.env.EXPIRES_IN ?? "3600";
  const expiresInSeconds = Number(expiresInRaw);
  if (!Number.isFinite(expiresInSeconds) || expiresInSeconds < 1) {
    throw createRenderServiceError({
      code: "CLI_INVALID_ARGUMENT",
      stage: "cli",
      message: `Invalid expires-in value "${expiresInRaw}"`,
      details: {
        flag: "--expires-in",
        value: expiresInRaw,
      },
    });
  }

  const artifact = await findLatestRenderArtifact(episodeId);
  if (!artifact) {
    throw createRenderServiceError({
      code: "ARTIFACT_NOT_FOUND",
      stage: "artifacts",
      message: `No render artifact found for episode "${episodeId}"`,
      details: {
        episodeId,
      },
    });
  }

  const presignedUrls =
    artifact.artifact.storageProvider === "r2"
      ? await createPresignedArtifactUrls(
          artifact.artifact,
          Math.floor(expiresInSeconds),
        )
      : {
          videoUrl: null,
          posterUrl: null,
          metadataUrl: null,
          logsUrl: null,
          expiresInSeconds: Math.floor(expiresInSeconds),
        };

  console.log(
    JSON.stringify(
      {
        ok: true,
        episodeId,
        profile: artifact.profile,
        createdAt: artifact.createdAt,
        artifactStorageProvider: artifact.artifact.storageProvider,
        artifactVideoPath: artifact.artifact.videoPath,
        artifactPosterPath: artifact.artifact.posterPath,
        artifactMetadataPath: artifact.artifact.metadataPath,
        artifactLogsPath: artifact.artifact.logsPath,
        cameraProgramPath: artifact.artifact.cameraProgramPath,
        cameraDiagnosticsPath: artifact.artifact.cameraDiagnosticsPath,
        projectionHashesPath: artifact.artifact.projectionHashesPath,
        cameraTracePath: artifact.artifact.cameraTracePath,
        ...presignedUrls,
      },
      null,
      2,
    ),
  );
}

async function sha256File(filePath: string): Promise<string> {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(filePath)) hash.update(chunk);
  return hash.digest("hex");
}

function positiveBudget(flag: string, fallback: number): number {
  const raw = argValue(flag);
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${flag} must be a positive number of milliseconds.`);
  }
  return value;
}

async function runReferenceBenchmark(): Promise<void> {
  const episodeId =
    argValue("--episode") ?? REFERENCE_RELEASE_PERFORMANCE_BUDGET.episodeId;
  const cameraPlanId =
    argValue("--camera-plan") ??
    REFERENCE_RELEASE_PERFORMANCE_BUDGET.cameraPlanId;
  const coldBudgetMs = positiveBudget(
    "--cold-budget-ms",
    REFERENCE_RELEASE_PERFORMANCE_BUDGET.coldMs,
  );
  const warmBudgetMs = positiveBudget(
    "--warm-budget-ms",
    REFERENCE_RELEASE_PERFORMANCE_BUDGET.warmMs,
  );
  const cacheRoot = await fs.mkdtemp(
    path.join(os.tmpdir(), "tokovo-render-benchmark-"),
  );
  const previousCacheRoot = process.env.TOKOVO_RENDER_CACHE_ROOT;
  process.env.TOKOVO_RENDER_CACHE_ROOT = cacheRoot;
  const runId = Date.now();

  try {
    const cold = await renderEpisodeArtifact({
      episodeId,
      cameraPlanId,
      jobId: `reference-benchmark-${runId}-cold`,
      profile: "release",
    });
    const warm = await renderEpisodeArtifact({
      episodeId,
      cameraPlanId,
      jobId: `reference-benchmark-${runId}-warm`,
      profile: "release",
    });
    const [
      coldVideoSha256,
      warmVideoSha256,
      coldPosterSha256,
      warmPosterSha256,
    ] = await Promise.all([
      sha256File(cold.videoPath),
      sha256File(warm.videoPath),
      sha256File(cold.posterPath),
      sha256File(warm.posterPath),
    ]);
    const result = evaluateReferenceRenderPerformance({
      coldMs: cold.metadata.timingMs.total,
      warmMs: warm.metadata.timingMs.total,
      coldVideoSha256,
      warmVideoSha256,
      coldPosterSha256,
      warmPosterSha256,
      coldDurationInFrames: cold.metadata.durationInFrames,
      warmDurationInFrames: warm.metadata.durationInFrames,
      coldBudgetMs,
      warmBudgetMs,
    });
    console.log(
      JSON.stringify(
        {
          benchmark: "reference-release",
          episodeId,
          cameraPlanId,
          budgets: {
            coldMs: coldBudgetMs,
            warmMs: warmBudgetMs,
            maximumWarmToColdRatio:
              REFERENCE_RELEASE_PERFORMANCE_BUDGET.maximumWarmToColdRatio,
          },
          ...result,
          cold: {
            metadataPath: cold.metadataPath,
            timingMs: cold.metadata.timingMs,
            renderCache: cold.metadata.renderCache,
          },
          warm: {
            metadataPath: warm.metadataPath,
            timingMs: warm.metadata.timingMs,
            renderCache: warm.metadata.renderCache,
          },
        },
        null,
        2,
      ),
    );
    if (!result.passed) process.exitCode = 1;
  } finally {
    if (previousCacheRoot === undefined) {
      delete process.env.TOKOVO_RENDER_CACHE_ROOT;
    } else {
      process.env.TOKOVO_RENDER_CACHE_ROOT = previousCacheRoot;
    }
    await fs.rm(cacheRoot, { recursive: true, force: true });
  }
}

async function runCameraCommand(): Promise<void> {
  const action = positional(1) ?? "programs";
  const episodeId =
    argValue("--episode") ??
    positional(2) ??
    process.env.EPISODE_ID ??
    DEFAULT_EPISODE_ID;
  if (action === "programs") {
    console.log(
      JSON.stringify(
        await getEpisodeCameraProgramManifests(episodeId),
        null,
        2,
      ),
    );
    return;
  }
  if (action === "explain") {
    const frameRaw = argValue("--frame") ?? "0";
    const frame = Number(frameRaw);
    if (!Number.isInteger(frame) || frame < 0) {
      throw new Error(`Invalid camera frame "${frameRaw}".`);
    }
    console.log(
      JSON.stringify(
        await explainEpisodeCameraFrame({
          episodeId,
          cameraPlanId: argValue("--camera-plan"),
          outputId: argValue("--output"),
          frame,
        }),
        null,
        2,
      ),
    );
    return;
  }
  if (action === "diff") {
    const leftCameraPlanId = argValue("--left");
    const rightCameraPlanId = argValue("--right");
    if (!leftCameraPlanId || !rightCameraPlanId) {
      throw new Error("camera diff requires --left <plan> and --right <plan>.");
    }
    console.log(
      JSON.stringify(
        await diffEpisodeCameraPlans({
          episodeId,
          leftCameraPlanId,
          rightCameraPlanId,
        }),
        null,
        2,
      ),
    );
    return;
  }
  if (action === "subjects") {
    console.log(
      JSON.stringify(
        { episodeId, schemas: getRegisteredCinematicSubjectSchemas() },
        null,
        2,
      ),
    );
    return;
  }
  throw new Error(`Unknown camera diagnostic command "${action}".`);
}

async function main(): Promise<void> {
  const command = positional(0) ?? "doctor";

  try {
    if (command === "doctor") {
      await runDoctor();
      return;
    }

    if (command === "smoke") {
      await fs.rm(path.join(repoRoot, ".remotion", "bundles"), {
        recursive: true,
        force: true,
      });
      process.env.EPISODE_ID = process.env.EPISODE_ID ?? "render-service-smoke";
      process.env.PROFILE = process.env.PROFILE ?? "fast-preview";
      process.env.TOKOVO_EPISODE_CATALOG_PROFILE =
        process.env.TOKOVO_EPISODE_CATALOG_PROFILE ?? "showcase";
      await runRender();
      return;
    }

    if (command === "preview") {
      await runPreview();
      return;
    }
    if (command === "inspect") {
      await runInspect();
      return;
    }

    if (command === "render") {
      await runRender();
      return;
    }

    if (command === "artifact-urls") {
      await runArtifactUrls();
      return;
    }

    if (command === "benchmark") {
      await runReferenceBenchmark();
      return;
    }

    if (command === "camera") {
      await runCameraCommand();
      return;
    }

    throw createRenderServiceError({
      code: "CLI_UNKNOWN_COMMAND",
      stage: "cli",
      message: `Unknown render-service command "${command}"`,
      details: {
        command,
      },
    });
  } finally {
    await closeBrowser();
  }
}

main().catch((error) => {
  const renderError = toRenderServiceError(error, {
    code: "RENDER_JOB_FAILED",
    stage: "cli",
    message: "Render-service command failed",
  });
  console.error("[render-service]", formatRenderServiceError(renderError), {
    ...getRenderServiceErrorData(renderError),
    cause: renderError.cause?.message,
  });
  process.exit(1);
});
