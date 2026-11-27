/**
 * @tokovo/episodes
 *
 * Production episode management with explicit registration.
 *
 * Author episodes with defineEpisode(options, story => ...).
 *
 * @see docs/ENGINEERING_HANDBOOK.md
 */

// =============================================================================
// REGISTRY
// =============================================================================
export {
  EpisodeRegistry,
  EpisodeRegistryDuplicateError,
  EpisodeRegistryValidationError,
  createEpisodeRegistry,
  getEpisodeRegistrySnapshot,
  validateEpisodeForRegistry,
} from "./registry/index.js";

// =============================================================================
// TYPES & HELPERS
// =============================================================================
export * from "./authoring.js";
export type {
  EpisodeMeta,
  EpisodeCategory,
  EpisodeCatalogType,
  EpisodeVisibility,
  EpisodeConfig,
  EpisodeDefinition,
  FormatId,
  CustomFormat,
} from "./types/index.js";
export {
  EpisodeMetaSchema,
  EpisodeConfigSchema,
  EpisodeDefinitionSchema,
  SHOWCASE_CATALOG_TYPES,
  isShowcaseCatalogType,
  resolveEpisodeCatalogType,
  resolveEpisodeCategory,
} from "./types/index.js";
export { withEpisodeMeta } from "./catalog/index.js";
export {
  createEpisodeRegistryForProfile,
  createEpisodeRegistryForProfiles,
  createTokovoRuntime,
  createTokovoRuntime as createReleaseRuntime,
  getEpisodeCatalog,
  getEpisodeCatalogForProfiles,
  getSharedTokovoRuntime,
  registerTokovoPlugins,
  resolveCatalogProfile,
} from "./runtime-bootstrap.js";
export type {
  TokovoCatalogProfile,
  TokovoRuntime,
} from "./runtime-bootstrap.js";
export { releaseEpisodes, showcaseEpisodes } from "./runtime/catalogs/index.js";

// =============================================================================
// FORMAT TEMPLATES
// =============================================================================
export {
  FORMATS,
  getFormat,
  listFormats,
  getFormatsByAspectRatio,
} from "./templates/index.js";
export type { VideoFormat } from "./templates/index.js";
