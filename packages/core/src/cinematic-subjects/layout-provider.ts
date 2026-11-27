import type { CinematicSubjectProvider } from "../types/cinematic-subject.js";
import type { LayoutState, SemanticRegion } from "../types/layout.js";
import type { CinematicSubjectRefIR, CinematicSubjectSchemaIR } from "@tokovo/ir";

/**
 * Defines an app-owned subject provider backed by the exact semantic regions
 * emitted by that app's canonical headless layout.
 */
export function createLayoutCinematicSubjectProvider(input: {
  ownerId: string;
  semanticSubjectIds: readonly string[];
  entityRegions?: CinematicSubjectSchemaIR["entityRegions"];
  entityForRegion?: (
    region: SemanticRegion,
  ) =>
    | Pick<Extract<CinematicSubjectRefIR, { kind: "entity" }>, "entityType" | "entityId" | "region">
    | undefined;
}): CinematicSubjectProvider {
  return {
    ownerId: input.ownerId,
    schema: {
      version: 1,
      ownerId: input.ownerId,
      semanticSubjectIds: [...input.semanticSubjectIds],
      entityRegions: input.entityRegions ?? {},
    },
    project(_world, layout, deviceId) {
      const semantic = (layout as LayoutState | undefined)?.semantic;
      if (!semantic) return [];
      return Object.values(semantic.regions).flatMap((region) => {
        const projection = {
          ref: {
            kind: "semantic" as const,
            deviceId,
            appId: input.ownerId,
            subjectId: region.id,
          },
          rect: region.rect,
          ...(typeof region.metadata?.textSizePx === "number"
            ? { textSizePx: region.metadata.textSizePx }
            : {}),
          coordinateSpace: "app-logical" as const,
          visible: region.rect.width > 0 && region.rect.height > 0,
          sourceVersion: 1,
          provenance: { ownerId: input.ownerId, regionId: region.id },
        };
        const entity = input.entityForRegion?.(region);
        return entity
          ? [
              projection,
              {
                ...projection,
                ref: { kind: "entity" as const, deviceId, appId: input.ownerId, ...entity },
              },
            ]
          : [projection];
      });
    },
  };
}
