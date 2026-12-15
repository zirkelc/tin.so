import { isImageUrl } from "@tin.so/core";
import { useEffect, useState } from "react";
import { forgetImageUrl } from "./image-url.ts";

/**
 * A field for the https URL of an image. The URL applies on Enter or when the field loses the
 * focus. The field is empty for an image from a file.
 */
export function ImageUrlField(props: {
  label: string;
  /** The source of the image: a URL or a data URL */
  value: string | undefined;
  onChange: (url: string) => void;
  onError: (message: string) => void;
}) {
  const shown = props.value !== undefined && isImageUrl(props.value) ? props.value : "";
  const [draft, setDraft] = useState(shown);
  useEffect(() => setDraft(shown), [shown]);
  const apply = () => {
    const url = draft.trim();
    if (url === "" || url === shown) return;
    if (!isImageUrl(url)) {
      props.onError("Use an https URL of an SVG, PNG or JPEG image.");
      return;
    }
    // A URL that the user enters again loads again, for example after a fix on its server
    forgetImageUrl(url);
    props.onChange(url);
  };
  return (
    <input
      type="url"
      className="image-url"
      aria-label={props.label}
      placeholder="https://…"
      spellCheck={false}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={apply}
      onKeyDown={(event) => {
        if (event.key === "Enter") apply();
      }}
    />
  );
}
