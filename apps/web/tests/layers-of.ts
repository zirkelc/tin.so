import type { LayerInput, SpecInput } from "@tin.so/core";

type Kind = LayerInput["type"];
type Fields<KIND extends Kind> = Omit<Extract<LayerInput, { type: KIND }>, "type">;

/**
 * The layers of a kind in a spec, in their order, without their type, so that a test compares them
 * with the fields that it gave. Without a spec, it gives an empty list.
 */
function layersIn<KIND extends Kind>(kind: KIND) {
  return (spec: SpecInput | undefined): Array<Fields<KIND>> =>
    (spec?.layers ?? [])
      .filter((layer): layer is Extract<LayerInput, { type: KIND }> => layer.type === kind)
      .map(({ type: _type, ...layer }) => layer);
}

export const windowsIn = layersIn("window");
export const textsIn = layersIn("text");
export const imagesIn = layersIn("image");

/** The types of the layers in a spec, in list order (the paint order). */
export function typesIn(spec: SpecInput | undefined): Array<Kind> | undefined {
  return spec?.layers.map((layer) => layer.type);
}
