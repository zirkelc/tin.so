import {
  BACKGROUNDS,
  CODE_FONTS,
  DEFAULT_THEME,
  encodeSpec,
  getFrameColors,
  imageSize,
  getSansFont,
  measureText,
  type SpecInput,
  THEMES,
  UI_FONT,
} from "@tin.so/core";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { DEFAULT_SPEC } from "../../src/state.ts";
import { listPresets } from "../../src/presets.ts";
import {
  codeField,
  mountApp,
  previewSvg,
  selectTrigger,
  specInUrl,
  themeId,
  themeName,
  remountApp,
  themeTrigger,
  unmountApp,
} from "./app.tsx";
import { imagesIn, textsIn, typesIn, windowsIn } from "../layers-of.ts";

const TWO_WINDOWS: SpecInput = {
  layers: [
    { type: "window", panes: [{ title: "a.ts", code: "const a = 1;" }] },
    { type: "window", panes: [{ title: "b.ts", code: "const b = 2;" }] },
  ],
};

// One window with a popover on the word "plans"
const POPOVER_SPEC: SpecInput = {
  layers: [
    {
      type: "window",
      panes: [
        {
          title: "a.ts",
          code: "const plans = 1;",
          annotations: [{ line: 1, match: "plans", code: "type Plans = number" }],
        },
      ],
    },
  ],
};

/**
 * Answers the requests to example.com, which the tests use as the server of images. Other
 * requests, such as the fonts of the editor, go to the real network.
 */
function stubImageServer(answer: () => Response | Promise<Response>) {
  const real = window.fetch.bind(window);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) =>
      String(input instanceof Request ? input.url : input).startsWith("https://example.com/")
        ? answer()
        : real(input, init),
    ),
  );
}

function windowRow(name: string) {
  return page.getByRole("button", { name, exact: true });
}

/** Waits until the element stops moving, because the zoom fits a new image first */
async function untilStill(element: Element): Promise<void> {
  let last = "";
  await expect
    .poll(() => {
      const now = JSON.stringify(element.getBoundingClientRect());
      const stable = now === last;
      last = now;
      return stable;
    })
    .toBe(true);
}

function windowCount(): number {
  return document.querySelectorAll(".window-row").length;
}

afterEach(() => {
  unmountApp();
});

describe("preview", () => {
  test("should render the default image", async () => {
    // Act
    await mountApp();

    // Assert
    await expect.poll(() => previewSvg()).not.toBeNull();
    const svg = previewSvg()!;
    const size = `${svg.getAttribute("width")} × ${svg.getAttribute("height")}`;
    await expect.element(page.getByText(size)).toBeVisible();
    await expect.element(codeField(1)).toHaveValue(windowsIn(DEFAULT_SPEC)[0]!.panes[0]!.code);
  });

  test("should show the logo and the name in the header", async () => {
    // Act
    await mountApp();

    // Assert
    const heading = page.getByRole("heading", { name: "tin.so" });
    await expect.element(heading).toBeVisible();
    const logo = heading.element().querySelector<HTMLImageElement>("img.logo")!;
    await expect.poll(() => logo.naturalWidth).toBe(256);
  });

  test("should load the fonts of the image", async () => {
    // Act
    await mountApp();

    // Assert
    await expect
      .poll(() =>
        [...document.fonts].some(
          (face) => face.family === `ci-${UI_FONT.id}` && face.status === "loaded",
        ),
      )
      .toBe(true);
  });

  test("should write the default spec into the URL fragment", async () => {
    // Act
    await mountApp();

    // Assert
    // A link carries the version of the spec
    await expect.poll(() => specInUrl()).toEqual({ v: 3, ...DEFAULT_SPEC });
  });

  test("should write typed code into the spec in the URL fragment", async () => {
    // Arrange
    await mountApp();

    // Act
    await userEvent.fill(codeField(1), "const team = 30;");

    // Assert
    await expect
      .poll(async () => windowsIn(await specInUrl())[0]?.panes[0]?.code)
      .toBe("const team = 30;");
    await expect.poll(() => previewSvg()?.textContent).toContain("team");
  });
});

describe("tab key", () => {
  const CODE = "if (ok) {\nreturn 1;\nreturn 2;\n}";

  // Opens a pane with the code and selects the two return lines
  async function selectReturnLines(code = CODE) {
    await mountApp();
    await window.tin.setSpec({ ...DEFAULT_SPEC, layers: [{ type: "window", panes: [{ code }] }] });
    await expect.element(codeField(1)).toHaveValue(code);
    const field = codeField(1).element() as HTMLTextAreaElement;
    field.focus();
    const start = code.indexOf("return 1");
    field.setSelectionRange(start, code.indexOf("}", start));
  }

  test("should indent the selected lines", async () => {
    // Arrange
    await selectReturnLines();

    // Act
    await userEvent.keyboard("{Tab}");

    // Assert
    await expect.element(codeField(1)).toHaveValue("if (ok) {\n  return 1;\n  return 2;\n}");
  });

  test("should bring back the code with undo after an indent", async () => {
    // Arrange
    await selectReturnLines();
    await userEvent.keyboard("{Tab}");
    await expect.element(codeField(1)).toHaveValue("if (ok) {\n  return 1;\n  return 2;\n}");

    // Act
    await userEvent.keyboard("{ControlOrMeta>}z{/ControlOrMeta}");

    // Assert
    await expect.element(codeField(1)).toHaveValue(CODE);
  });

  test("should outdent the selected lines with Shift+Tab", async () => {
    // Arrange
    await selectReturnLines("if (ok) {\n  return 1;\n  return 2;\n}");

    // Act
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}");

    // Assert
    await expect.element(codeField(1)).toHaveValue(CODE);
  });
});

describe("links", () => {
  test("should open the spec of a link", async () => {
    // Arrange
    const spec: SpecInput = {
      theme: "nord",
      layers: [{ type: "window", panes: [{ code: "echo linked" }] }],
    };
    window.history.replaceState(null, "", `#spec=${await encodeSpec(spec)}`);

    // Act
    await mountApp();

    // Assert
    await expect.element(codeField(1)).toHaveValue("echo linked");
    await expect.element(themeTrigger()).toHaveTextContent("Nord");
  });

  test("should show a message and the default image for a link with an invalid spec", async () => {
    // Arrange
    const spec = { theme: "no-such-theme", layers: [{ type: "window", panes: [{ code: "x" }] }] };
    window.history.replaceState(null, "", `#spec=${await encodeSpec(spec)}`);

    // Act
    await mountApp();

    // Assert
    await expect
      .element(page.getByText("The link has an invalid spec, so the default image shows"))
      .toBeVisible();
    await expect.element(codeField(1)).toHaveValue(windowsIn(DEFAULT_SPEC)[0]!.panes[0]!.code);
  });

  test("should open a code file that the installed app gets from the system", async () => {
    // Arrange
    let consumer:
      | ((params: { files: Array<{ getFile: () => Promise<File> }> }) => void)
      | undefined;
    vi.stubGlobal("launchQueue", { setConsumer: (next: typeof consumer) => (consumer = next) });
    await mountApp();
    const file = new File(["print('hi')"], "main.py", { type: "text/plain" });
    // The editor takes launched files after its first spec opens
    await expect.poll(() => typeof consumer).toBe("function");

    // Act
    consumer?.({ files: [{ getFile: async () => file }] });

    // Assert
    await expect
      .poll(async () => windowsIn(await specInUrl()))
      .toEqual([{ panes: [{ title: "main.py", code: "print('hi')" }] }]);
  });
});

describe("new images in the free layout", () => {
  // A small window far from the right edge
  const BEFORE: SpecInput = {
    width: 600,
    height: 400,
    layers: [{ type: "window", x: 50, y: 50, width: 200, panes: [{ code: "const a = 1;" }] }],
  };
  // A larger window near the right edge, in an image of the same size
  const AFTER: SpecInput = {
    width: 600,
    height: 400,
    layers: [{ type: "window", x: 300, y: 50, width: 280, panes: [{ code: "const a = 1;" }] }],
  };

  test("should keep the size of the image of a new link", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(BEFORE);

    // Act
    window.location.hash = `#spec=${await encodeSpec(AFTER)}`;

    // Assert
    await expect.poll(() => windowsIn(window.tin.getSpec())[0]?.x).toBe(300);
    await expect.poll(() => window.tin.getSpec().width).toBe(600);
  });

  test("should keep the size of the image of a new spec from the page API", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(BEFORE);

    // Act
    await window.tin.setSpec(AFTER);

    // Assert
    expect(window.tin.getSpec().width).toBe(600);
  });
});

describe("theme", () => {
  test("should change the theme with a click on an option and keep the list open", async () => {
    // Arrange
    await mountApp();

    // Act
    await themeTrigger().click();
    await page.getByRole("option", { name: "Nord", exact: true }).click();

    // Assert
    await expect.poll(async () => (await specInUrl())?.theme).toBe("nord");
    await expect.element(themeTrigger()).toHaveTextContent("Nord");
    await expect.element(page.getByRole("listbox", { name: "Theme" })).toBeVisible();
    await expect
      .element(page.getByRole("option", { name: /^Nord/ }))
      .toHaveAttribute("aria-selected", "true");
  });

  test("should close the theme list with its close button", async () => {
    // Arrange
    await mountApp();
    await themeTrigger().click();
    const list = page.getByRole("listbox", { name: "Theme" });
    await expect.element(list).toBeVisible();

    // Act
    await page.getByRole("button", { name: "Close" }).click();

    // Assert
    await expect.element(list).not.toBeInTheDocument();
  });

  test("should show the colors that the selected theme gives code in the closed theme field", async () => {
    // Arrange
    await mountApp();

    // Act
    await window.tin.setSpec({ ...DEFAULT_SPEC, theme: "vscode" });

    // Assert
    await expect.element(themeTrigger()).toHaveTextContent("VS Code");
    const dots = [...themeTrigger().element().querySelectorAll<HTMLElement>(".theme-palette span")];
    const colors = dots.map((dot) => dot.style.backgroundColor);
    // The blue of keywords such as const and function, which the summary colors of the theme lack
    expect(colors).toContain("rgb(86, 156, 214)");
    expect(colors.length).toBe(7);
  });

  test("should show each theme with its background and a window in its colors", async () => {
    // Arrange
    await mountApp();
    const theme = THEMES.find((theme) => theme.id === "nord")!;

    // Act
    await themeTrigger().click();

    // Assert
    const option = page.getByRole("option", { name: "Nord", exact: true });
    await expect.element(option).toBeVisible();
    const thumbnail = option.element().querySelector<HTMLElement>(".theme-thumbnail")!;
    const window = thumbnail.querySelector<HTMLElement>(".background-preview-window")!;
    const expected = document.createElement("span");
    expected.style.background = getFrameColors(theme, "dark").background;
    expect(window.style.backgroundColor).toBe(expected.style.backgroundColor);
    expect(document.querySelectorAll('[role="option"] .theme-thumbnail').length).toBe(
      THEMES.length,
    );
    expect(themeTrigger().element().querySelector(".theme-thumbnail")).toBe(null);
  });

  test("should list only the themes of code editors", async () => {
    // Arrange
    await mountApp();

    // Act
    await themeTrigger().click();

    // Assert
    await expect.element(page.getByRole("listbox", { name: "Theme" })).toBeVisible();
    const names = [...document.querySelectorAll(".select-option .select-value")].map(
      (option) => option.textContent,
    );
    expect(names).toContain("Dracula");
    expect(names).not.toContain("Candy");
  });

  test("should find a theme with the search field", async () => {
    // Arrange
    await mountApp();
    await themeTrigger().click();

    // Act
    await userEvent.fill(page.getByRole("textbox", { name: "Search Theme" }), "tokyo");
    await userEvent.keyboard("{Enter}");

    // Assert
    await expect.poll(async () => (await specInUrl())?.theme).toBe("tokyo-night");
  });

  test("should preview a theme with the arrow keys", async () => {
    // Arrange
    await mountApp();
    await themeTrigger().click();

    // Act
    await userEvent.keyboard("{ArrowDown}");

    // Assert
    const activeName = document.querySelector(".select-option.active .select-value")?.textContent;
    expect(activeName).not.toBe(themeName(DEFAULT_THEME));
    await expect.poll(async () => (await specInUrl())?.theme).toBe(themeId(activeName ?? ""));
    await expect.element(page.getByRole("listbox", { name: "Theme" })).toBeVisible();
  });

  test("should restore the theme with Escape after a preview", async () => {
    // Arrange
    await mountApp();
    await themeTrigger().click();
    await userEvent.keyboard("{ArrowDown}");
    await expect.poll(async () => (await specInUrl())?.theme).not.toBe(DEFAULT_THEME);

    // Act
    await userEvent.keyboard("{Escape}");

    // Assert
    await expect.poll(async () => (await specInUrl())?.theme).toBe(DEFAULT_THEME);
    await expect.element(themeTrigger()).toHaveTextContent(themeName(DEFAULT_THEME)!);
    await expect.element(page.getByRole("listbox", { name: "Theme" })).not.toBeInTheDocument();
  });

  test("should preview the theme one row of three below with the arrow key", async () => {
    // Arrange
    await mountApp();
    await themeTrigger().click();
    const index = THEMES.findIndex((theme) => theme.id === DEFAULT_THEME);

    // Act
    await userEvent.keyboard("{ArrowDown}");

    // Assert
    await expect.poll(async () => (await specInUrl())?.theme).toBe(THEMES[index + 3]!.id);
  });

  test("should preview a theme under the mouse", async () => {
    // Arrange
    await mountApp();
    await themeTrigger().click();

    // Act
    await page.getByRole("option", { name: "Nord", exact: true }).hover();

    // Assert
    await expect.poll(async () => (await specInUrl())?.theme).toBe("nord");
    await expect.element(page.getByRole("listbox", { name: "Theme" })).toBeVisible();
  });

  test("should restore the theme and the background when the mouse leaves the list", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({ ...DEFAULT_SPEC, background: { color: "#123456" } });
    await themeTrigger().click();
    await page.getByRole("option", { name: "Nord", exact: true }).hover();
    await expect.poll(async () => (await specInUrl())?.theme).toBe("nord");

    // Act
    await page.getByRole("textbox", { name: "Search Theme" }).hover();

    // Assert
    await expect.poll(async () => (await specInUrl())?.theme).toBe(DEFAULT_THEME);
    expect((await specInUrl())?.background?.color).toBe("#123456");
  });

  test("should keep a theme that was clicked after a preview", async () => {
    // Arrange
    await mountApp();
    await themeTrigger().click();
    const nord = page.getByRole("option", { name: /^Nord/ });
    await nord.hover();
    await expect.poll(async () => (await specInUrl())?.theme).toBe("nord");

    // Act
    await nord.click();
    await page.getByRole("textbox", { name: "Search Theme" }).hover();

    // Assert
    await expect.element(nord).toHaveAttribute("aria-selected", "true");
    await expect.poll(async () => (await specInUrl())?.theme).toBe("nord");
  });
});

describe("font", () => {
  const fontTrigger = () => selectTrigger("Font");

  test("should show each font name in its own font", async () => {
    // Arrange
    await mountApp();
    const font = CODE_FONTS[1]!;

    // Act
    await fontTrigger().click();

    // Assert
    const label = page
      .getByRole("option", { name: font.name, exact: true })
      .element()
      .querySelector<HTMLElement>(".select-value")!;
    expect(label.style.fontFamily.startsWith(`ci-${font.id}`)).toBe(true);
  });

  test("should keep the font list open after a choice", async () => {
    // Arrange
    await mountApp();
    const font = CODE_FONTS[1]!;
    await fontTrigger().click();

    // Act
    await page.getByRole("option", { name: font.name, exact: true }).click();

    // Assert
    await expect.poll(async () => (await specInUrl())?.font).toBe(font.id);
    await expect.element(page.getByRole("listbox", { name: "Font" })).toBeVisible();
    await expect
      .element(page.getByRole("option", { name: new RegExp(`^${font.name}`) }))
      .toHaveAttribute("aria-selected", "true");
  });

  test("should preview a font under the mouse and restore it when the mouse leaves", async () => {
    // Arrange
    await mountApp();
    const font = CODE_FONTS[1]!;
    await fontTrigger().click();

    // Act
    await page.getByRole("option", { name: font.name, exact: true }).hover();
    await expect.poll(async () => (await specInUrl())?.font).toBe(font.id);
    await themeTrigger().hover();

    // Assert
    await expect.poll(async () => (await specInUrl())?.font).toBe(undefined);
  });
});

describe("background", () => {
  const backgroundTrigger = () => page.getByRole("button", { name: /^Background: / });
  const CORAL = BACKGROUNDS.find((preset) => preset.id === "coral")!.css;

  test.each([
    ["Gradient", "Coral", CORAL],
    ["Mesh", "Orchid", BACKGROUNDS.find((preset) => preset.id === "mesh-orchid")!.css],
    ["Solid", "Black", "#000000"],
  ])("should set a background from the %s swatches", async (tab, name, expected) => {
    // Arrange
    await mountApp();
    await backgroundTrigger().click();
    await page
      .getByRole("radiogroup", { name: "Kind of background" })
      .getByRole("radio", { name: tab })
      .click();

    // Act
    await page.getByRole("button", { name, exact: true }).click();

    // Assert
    await expect.poll(async () => (await specInUrl())?.background?.color).toBe(expected);
    await expect.element(backgroundTrigger()).toHaveAttribute("aria-label", `Background: ${name}`);
  });

  test.each([
    ["Light red", "#fecaca"],
    ["Dark red", "#7f1d1d"],
    ["Light cyan", "#a5f3fc"],
    ["Dark indigo", "#312e81"],
  ])("should offer the solid color %s", async (name, expected) => {
    // Arrange
    await mountApp();
    await backgroundTrigger().click();
    await page
      .getByRole("radiogroup", { name: "Kind of background" })
      .getByRole("radio", { name: "Solid" })
      .click();

    // Act
    await page.getByRole("button", { name, exact: true }).click();

    // Assert
    await expect.poll(async () => (await specInUrl())?.background?.color).toBe(expected);
  });

  test("should preview a background preset under the mouse and restore it after", async () => {
    // Arrange
    const twilight = BACKGROUNDS.find((preset) => preset.id === "twilight")!.css;
    await mountApp();
    await window.tin.setSpec({ ...DEFAULT_SPEC, background: { color: twilight } });
    await backgroundTrigger().click();
    const coral = page.getByRole("button", { name: "Coral" });

    // Act
    await coral.hover();
    await expect.poll(async () => (await specInUrl())?.background?.color).toBe(CORAL);
    await page.getByRole("textbox", { name: "CSS gradient" }).hover();

    // Assert
    await expect.poll(async () => (await specInUrl())?.background?.color).toBe(twilight);
    await expect.element(coral).toHaveAttribute("aria-pressed", "false");
  });

  test("should move through the background presets with the arrow keys", async () => {
    // Arrange
    const gradients = BACKGROUNDS.filter((preset) => preset.kind === "gradient");
    const at = gradients.findIndex((preset) => preset.id === "coral");
    await mountApp();
    await backgroundTrigger().click();
    page.getByRole("button", { name: "Coral" }).element().focus();

    // Act
    await userEvent.keyboard("{ArrowRight}");

    // Assert
    const next = gradients[at + 1]!;
    await expect.poll(async () => (await specInUrl())?.background?.color).toBe(next.css);
    expect(document.activeElement?.getAttribute("aria-label")).toBe(next.name);
  });

  test("should move one row of three gradients down with the arrow key", async () => {
    // Arrange
    const gradients = BACKGROUNDS.filter((preset) => preset.kind === "gradient");
    await mountApp();
    await backgroundTrigger().click();
    page.getByRole("button", { name: gradients[0]!.name }).element().focus();

    // Act
    await userEvent.keyboard("{ArrowDown}");

    // Assert
    await expect.poll(async () => (await specInUrl())?.background?.color).toBe(gradients[3]!.css);
  });

  test("should restore the background with Escape after an arrow key preview", async () => {
    // Arrange
    await mountApp();
    await backgroundTrigger().click();
    page.getByRole("button", { name: "Coral" }).element().focus();
    await userEvent.keyboard("{ArrowDown}");
    await expect.poll(async () => (await specInUrl())?.background?.color).not.toBe(undefined);

    // Act
    await userEvent.keyboard("{Escape}");

    // Assert
    await expect.poll(async () => (await specInUrl())?.background?.color).toBe(undefined);
  });

  test("should keep a background preset that was clicked after a preview", async () => {
    // Arrange
    await mountApp();
    await backgroundTrigger().click();
    const coral = page.getByRole("button", { name: "Coral" });
    await coral.hover();

    // Act
    await coral.click();
    await page.getByRole("textbox", { name: "CSS gradient" }).hover();

    // Assert
    await expect.poll(async () => (await specInUrl())?.background?.color).toBe(CORAL);
    await expect.element(coral).toHaveAttribute("aria-pressed", "true");
  });

  test.each([
    ["Theme", "ambient-theme", "Ambient theme"],
    ["Code", "ambient-code", "Ambient code"],
    ["Halo", "ambient-halo", "Ambient halo"],
    ["Spotlight", "ambient-spotlight", "Ambient spotlight"],
    ["Stage", "ambient-stage", "Ambient stage"],
    ["Blur", "ambient-blur", "Ambient blur"],
  ])("should set the ambient background %s", async (name, expected, label) => {
    // Arrange
    await mountApp();
    await backgroundTrigger().click();
    await page.getByRole("radio", { name: "Ambient" }).click();

    // Act
    await page.getByRole("button", { name, exact: true }).click();

    // Assert
    await expect.poll(async () => (await specInUrl())?.background?.color).toBe(expected);
    await expect.element(backgroundTrigger()).toHaveAttribute("aria-label", `Background: ${label}`);
  });

  test("should make the background transparent with the opacity 0", async () => {
    // Arrange
    await mountApp();
    const slider = page.getByRole("slider", { name: "Opacity" });

    // Act
    await slider.click();
    await userEvent.keyboard("{Home}");

    // Assert
    await expect.poll(async () => (await specInUrl())?.background?.opacity).toBe(0);
    await expect
      .element(backgroundTrigger())
      .toHaveAttribute("aria-label", "Background: Transparent");
  });

  test("should show the opacity slider outside the background panel", async () => {
    // Arrange
    await mountApp();

    // Act
    const slider = page.getByRole("slider", { name: "Opacity" });

    // Assert
    await expect.element(slider).toBeVisible();
    await expect.element(page.getByRole("dialog", { name: "Background" })).not.toBeInTheDocument();
  });

  test("should set a CSS gradient from the text field", async () => {
    // Arrange
    await mountApp();
    await backgroundTrigger().click();
    const field = page.getByRole("textbox", { name: "CSS gradient" });

    // Act
    await userEvent.fill(field, "linear-gradient(90deg, #112233, #445566)");

    // Assert
    await expect
      .poll(async () => (await specInUrl())?.background?.color)
      .toBe("linear-gradient(90deg, #112233, #445566)");
    await expect.element(field).toHaveAttribute("aria-invalid", "false");
  });

  test("should keep the background for a CSS gradient that is not valid", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({ ...DEFAULT_SPEC, background: { color: CORAL } });
    await backgroundTrigger().click();
    const field = page.getByRole("textbox", { name: "CSS gradient" });

    // Act
    await userEvent.fill(field, "linear-gradient(90deg, #112233");

    // Assert
    await expect.element(field).toHaveAttribute("aria-invalid", "true");
    expect((await specInUrl())?.background?.color).toBe(CORAL);
  });

  test.each(["Gradient", "Mesh"])(
    "should show the %s tiles without a window of the theme",
    async (tab) => {
      // Arrange
      await mountApp();
      await backgroundTrigger().click();

      // Act
      await page
        .getByRole("radiogroup", { name: "Kind of background" })
        .getByRole("radio", { name: tab })
        .click();

      // Assert
      await expect
        .element(
          page
            .getByRole("button", { name: "Orchid" })
            .or(page.getByRole("button", { name: "Coral" })),
        )
        .toBeVisible();
      expect(document.querySelectorAll(".background-preview-window").length).toBe(0);
    },
  );

  test("should order the kinds of background as gradient, mesh, ambient and solid", async () => {
    // Arrange
    await mountApp();

    // Act
    await backgroundTrigger().click();

    // Assert
    const kinds = page.getByRole("radiogroup", { name: "Kind of background" }).getByRole("radio");
    await expect.element(kinds.first()).toBeVisible();
    expect(kinds.elements().map((kind) => kind.textContent)).toEqual([
      "Gradient",
      "Mesh",
      "Ambient",
      "Solid",
    ]);
  });

  test("should set a custom color from the RGB fields", async () => {
    // Arrange
    await mountApp();
    await backgroundTrigger().click();
    await page.getByRole("button", { name: "Custom", exact: true }).click();

    // Act
    await userEvent.fill(page.getByRole("spinbutton", { name: "R" }), "17");
    await userEvent.fill(page.getByRole("spinbutton", { name: "G" }), "34");
    await userEvent.fill(page.getByRole("spinbutton", { name: "B" }), "51");

    // Assert
    await expect.poll(async () => (await specInUrl())?.background?.color).toBe("#112233");
    await expect.element(backgroundTrigger()).toHaveAttribute("aria-label", "Background: Custom");
  });

  test("should set a custom color with the saturation and brightness square", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({ ...DEFAULT_SPEC, background: { color: "#800000" } });
    await backgroundTrigger().click();
    await page.getByRole("button", { name: "Custom", exact: true }).click();
    const square = page.getByRole("slider", { name: "Saturation and brightness" });
    (square.element() as HTMLElement).focus();

    // Act
    await userEvent.keyboard("{Shift>}{ArrowUp}{/Shift}");

    // Assert
    await expect.poll(async () => (await specInUrl())?.background?.color).toBe("#9a0000");
    await expect.element(square).toHaveAttribute("aria-valuetext", "#9a0000");
  });

  test("should keep a chosen background and the opacity when the theme changes", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({ ...DEFAULT_SPEC, background: { color: "#000000", opacity: 0.5 } });

    // Act
    await themeTrigger().click();
    await page.getByRole("option", { name: "Nord", exact: true }).click();

    // Assert
    await expect.poll(async () => (await specInUrl())?.theme).toBe("nord");
    expect((await specInUrl())?.background?.color).toBe("#000000");
    expect((await specInUrl())?.background?.opacity).toBe(0.5);
  });

  test("should reset a chosen background to the background of the theme", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({ ...DEFAULT_SPEC, background: { color: "#000000" } });

    // Act
    await page.getByRole("button", { name: "Use the theme background" }).click();

    // Assert
    await expect.poll(async () => (await specInUrl())?.background?.color).toBe(undefined);
    await expect
      .element(page.getByRole("button", { name: "Use the theme background" }))
      .not.toBeInTheDocument();
  });

  test.each([
    ["dark", "primer"],
    ["light", "azure"],
  ] as const)("should show the background preset of the theme in the mode %s", async (mode, id) => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({ ...DEFAULT_SPEC, theme: "vscode", mode });

    // Act
    await backgroundTrigger().click();

    // Assert
    const css = BACKGROUNDS.find((preset) => preset.id === id)!.css;
    await expect.element(page.getByRole("textbox", { name: "CSS gradient" })).toHaveValue(css);
  });

  test("should show the background as a color bar below the theme", async () => {
    // Act
    await mountApp();
    await window.tin.setSpec({ ...DEFAULT_SPEC, background: { color: "#123456", opacity: 0.5 } });

    // Assert
    const bar = () => document.querySelector<HTMLElement>(".background-bar > span");
    await expect.poll(() => bar()?.style.background).toBe("rgb(18, 52, 86)");
    expect(bar()?.style.opacity).toBe("0.5");
    const labels = [...document.querySelectorAll(".sidebar .field-label")].map(
      (label) => label.textContent,
    );
    expect(labels.slice(0, 2)).toEqual(["Theme", "Background"]);
  });

  test("should show a background of a spec that the list does not have", async () => {
    // Act
    await mountApp();
    await window.tin.setSpec({ ...DEFAULT_SPEC, background: { color: "#123456" } });

    // Assert
    await expect.element(backgroundTrigger()).toHaveAttribute("aria-label", "Background: Custom");
  });
});

describe("line numbers", () => {
  const imageSwitch = () => page.getByRole("switch", { name: "Line numbers", exact: true });
  const paneSwitch = () => page.getByRole("switch", { name: "Line numbers of pane 1" });

  test("should follow the line numbers of the image in a pane", async () => {
    // Arrange
    await mountApp();

    // Act
    await imageSwitch().click();

    // Assert
    await expect.poll(async () => (await specInUrl())?.lineNumbers).toBe(true);
    await expect.element(paneSwitch()).toHaveAttribute("aria-checked", "true");
    expect(windowsIn(await specInUrl())[0]?.panes[0]?.lineNumbers).toBe(undefined);
  });

  test("should turn off the line numbers of one pane", async () => {
    // Arrange
    await mountApp();
    await imageSwitch().click();
    await expect.element(paneSwitch()).toHaveAttribute("aria-checked", "true");

    // Act
    await paneSwitch().click();

    // Assert
    await expect
      .poll(async () => windowsIn(await specInUrl())[0]?.panes[0]?.lineNumbers)
      .toBe(false);
    expect((await specInUrl())?.lineNumbers).toBe(true);
    await expect.element(imageSwitch()).toHaveAttribute("aria-checked", "true");
  });

  test("should remove the value of a pane that matches the image again", async () => {
    // Arrange
    await mountApp();
    await paneSwitch().click();
    await expect
      .poll(async () => windowsIn(await specInUrl())[0]?.panes[0]?.lineNumbers)
      .toBe(true);

    // Act
    await paneSwitch().click();

    // Assert
    await expect
      .poll(async () => windowsIn(await specInUrl())[0]?.panes[0]?.lineNumbers)
      .toBe(undefined);
    await expect.element(paneSwitch()).toHaveAttribute("aria-checked", "false");
  });
});

describe("windows", () => {
  test("should select a window in the list of windows", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(TWO_WINDOWS);

    // Act
    await windowRow("b.ts").click();

    // Assert
    await expect.element(windowRow("b.ts")).toHaveAttribute("aria-pressed", "true");
    await expect.element(windowRow("a.ts")).toHaveAttribute("aria-pressed", "false");
    await expect.element(windowRow("b.ts")).toHaveAttribute("aria-expanded", "true");
  });

  test("should place a new window next to the last one when the windows have positions", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({
      width: 960,
      height: 540,
      layers: [{ type: "window", x: 64, y: 80, panes: [{ title: "a.ts", code: "a" }] }],
    });

    // Act
    await page.getByRole("button", { name: "Add window" }).last().click();

    // Assert
    await expect
      .poll(async () => windowsIn(await specInUrl())[1])
      .toEqual({ x: 104, y: 120, panes: [{ title: "untitled.ts", code: "" }] });
  });

  test("should add a window to the selection with a shift-click", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(TWO_WINDOWS);
    await windowRow("b.ts").click();

    // Act
    await windowRow("a.ts").click({ modifiers: ["Shift"] });

    // Assert
    await expect.element(windowRow("a.ts")).toHaveAttribute("aria-pressed", "true");
    await expect.element(windowRow("b.ts")).toHaveAttribute("aria-pressed", "true");
    await expect.element(page.getByText("2 selected")).toBeVisible();
    await expect.element(page.getByRole("toolbar", { name: "2 windows" })).toBeVisible();
  });

  // No active theme has a title bar in a code font. The test comes back with the company themes.
  test.skip("should make the title field as wide as its placeholder in the code font of the title bar", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({
      theme: "triggerdev",
      layers: [{ type: "window", tabs: true, panes: [{ title: "main.ts", code: "x" }] }],
    });
    const field = page.getByRole("textbox", { name: "Title of window 1" });
    await expect.element(field).toBeVisible();
    await document.fonts.ready;
    const input = field.element() as HTMLInputElement;
    const style = getComputedStyle(input);
    const text = document.createElement("span");
    text.textContent = input.placeholder;
    Object.assign(text.style, {
      font: style.font,
      letterSpacing: style.letterSpacing,
      position: "absolute",
      whiteSpace: "pre",
    });
    document.body.append(text);

    // Act
    const textWidth = text.offsetWidth;
    text.remove();

    // Assert
    expect(input.placeholder).toBe("Untitled");
    expect(input.clientWidth).toBeGreaterThanOrEqual(textWidth);
  });

  test("should not show the window of a selected popover as selected", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(POPOVER_SPEC);

    // Act
    await page.getByRole("textbox", { name: "Code of popover 1 of window 1, pane 1" }).click();

    // Assert
    await expect.element(page.getByRole("group", { name: "Selected popover" })).toBeVisible();
    await expect.element(windowRow("a.ts")).toHaveAttribute("aria-pressed", "false");
    await expect.element(windowRow("a.ts")).toHaveAttribute("aria-expanded", "true");
  });

  test("should select a window with a click in its code", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(TWO_WINDOWS);
    await windowRow("b.ts").click();

    // Act
    await codeField(1).click();

    // Assert
    await expect.element(windowRow("a.ts")).toHaveAttribute("aria-pressed", "true");
    await expect.element(windowRow("b.ts")).toHaveAttribute("aria-pressed", "false");
  });

  test("should duplicate the selected window with Cmd+D", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(TWO_WINDOWS);
    await windowRow("b.ts").click();

    // Act
    await userEvent.keyboard("{Control>}d{/Control}");

    // Assert
    await expect.poll(windowCount).toBe(3);
    await expect.poll(async () => windowsIn(await specInUrl()).length).toBe(3);
    const codes = windowsIn(window.tin.getSpec()).map((item) => item.panes[0]?.code);
    expect(codes).toEqual(["const a = 1;", "const b = 2;", "const b = 2;"]);
  });

  test("should remove the selected window with Delete", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(TWO_WINDOWS);
    await windowRow("b.ts").click();

    // Act
    await userEvent.keyboard("{Delete}");

    // Assert
    await expect.poll(windowCount).toBe(1);
    await expect.poll(async () => windowsIn(await specInUrl()).length).toBe(1);
    await expect.element(codeField(1)).toHaveValue("const a = 1;");
  });

  test("should remove the last window on Delete and keep the size of the image", async () => {
    // Arrange
    await mountApp();
    await expect.element(windowRow("counter.tsx")).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => previewSvg()).not.toBeNull();
    const before = previewSvg()!.getAttribute("viewBox");

    // Act
    await userEvent.keyboard("{Delete}");

    // Assert
    await expect.poll(windowCount).toBe(0);
    const spec = window.tin.getSpec();
    expect(windowsIn(spec).length).toBe(0);
    expect(`0 0 ${spec.width} ${spec.height}`).toBe(before);
    await expect.poll(() => previewSvg()?.getAttribute("viewBox")).toBe(before);
    await expect.poll(async () => windowsIn(await specInUrl()).length).toBe(0);
  });

  test("should add a window to an image without windows", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({ width: 400, height: 300, layers: [] });
    await expect.poll(windowCount).toBe(0);

    // Act
    await page.getByRole("button", { name: "Add window" }).last().click();

    // Assert
    await expect.poll(windowCount).toBe(1);
    expect(windowsIn(window.tin.getSpec()).length).toBe(1);
  });
});

describe("popover list", () => {
  test("should list the popovers of a pane and select one with a click", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(POPOVER_SPEC);
    const row = page.getByRole("button", { name: "Popover plans, line 1" });

    // Act
    await row.click();

    // Assert
    await expect.element(row).toHaveAttribute("aria-pressed", "true");
    await expect.element(page.getByRole("group", { name: "Selected popover" })).toBeVisible();
    await expect.element(windowRow("a.ts")).toHaveAttribute("aria-expanded", "true");
    expect(document.querySelectorAll(".hover-group.selected").length).toBe(1);
  });

  test("should highlight the popover in the image while the pointer is on its row", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(POPOVER_SPEC);

    // Act
    await page.getByRole("button", { name: "Popover plans, line 1" }).hover();

    // Assert
    await expect.poll(() => document.querySelectorAll(".selection.hovered").length).toBe(1);
  });

  test("should remove a popover with the button in its row", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(POPOVER_SPEC);

    // Act
    await page.getByRole("button", { name: "Remove popover plans" }).click();

    // Assert
    await expect.poll(() => windowsIn(window.tin.getSpec())[0]?.panes[0]?.annotations).toEqual([]);
  });

  test("should show the line that a popover is attached to in its settings", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(POPOVER_SPEC);

    // Act
    await page.getByRole("button", { name: "Popover plans, line 1" }).click();

    // Assert
    await expect
      .element(
        page.getByRole("group", { name: "Selected popover" }).getByText("Line 1", { exact: true }),
      )
      .toBeVisible();
  });

  test("should set the padding of the selected popover", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(POPOVER_SPEC);
    await page.getByRole("button", { name: "Popover plans, line 1" }).click();

    // Act
    await page
      .getByRole("group", { name: "Selected popover" })
      .getByRole("radio", { name: "12" })
      .click();

    // Assert
    await expect
      .poll(() => windowsIn(window.tin.getSpec())[0]?.panes[0]?.annotations?.[0]?.padding)
      .toBe(12);
  });

  test("should make a popover with a size fit its code again", async () => {
    // Arrange
    await mountApp();
    const [pane] = windowsIn(POPOVER_SPEC)[0]!.panes;
    await window.tin.setSpec({
      layers: [
        {
          type: "window",
          panes: [
            { ...pane!, annotations: [{ ...pane!.annotations![0]!, width: 300, height: 90 }] },
          ],
        },
      ],
    });
    await page.getByRole("button", { name: "Popover plans, line 1" }).click();

    // Act
    await page
      .getByRole("group", { name: "Selected popover" })
      .getByRole("button", { name: "Fit" })
      .click();

    // Assert
    await expect
      .poll(() => windowsIn(window.tin.getSpec())[0]?.panes[0]?.annotations?.[0])
      .toEqual({ line: 1, match: "plans", code: "type Plans = number" });
  });

  test("should explain what it means that a popover is attached to its line", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(POPOVER_SPEC);
    await page.getByRole("button", { name: "Popover plans, line 1" }).click();

    // Act
    const term = page
      .getByRole("group", { name: "Selected popover" })
      .getByText("Line 1", { exact: true });

    // Assert
    await expect.element(term).toHaveAccessibleDescription(/moves with it/);
  });

  test("should show no place in the row of a popover that was moved", async () => {
    // Arrange
    await mountApp();

    // Act
    await window.tin.setSpec({
      layers: [
        {
          type: "window",
          panes: [
            {
              title: "a.ts",
              code: "const plans = 1;",
              annotations: [{ line: 1, x: 40, y: 40, code: "type Plans = number" }],
            },
          ],
        },
      ],
    });

    // Assert
    const row = page.getByRole("button", { name: /^Popover type Plans = number/ });
    await expect.element(row).toBeVisible();
    expect(row.element().textContent).toBe("type Plans = number");
  });

  test("should mark a popover whose text is not in the code", async () => {
    // Arrange
    await mountApp();

    // Act
    await window.tin.setSpec({
      layers: [
        {
          type: "window",
          panes: [
            {
              title: "a.ts",
              code: "const a = 1;",
              annotations: [{ line: 1, match: "plans", code: "type Plans = number" }],
            },
          ],
        },
      ],
    });

    // Assert
    await expect
      .element(page.getByRole("button", { name: "Popover plans, line 1" }))
      .toHaveTextContent("plansnot in code");
  });
});

describe("copy and paste", () => {
  test("should paste copied windows as new windows", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(TWO_WINDOWS);
    await windowRow("b.ts").click();
    const clipboard = new DataTransfer();
    document.body.dispatchEvent(
      new ClipboardEvent("copy", { bubbles: true, clipboardData: clipboard }),
    );

    // Act
    document.body.dispatchEvent(
      new ClipboardEvent("paste", { bubbles: true, clipboardData: clipboard }),
    );

    // Assert
    await expect.poll(windowCount).toBe(3);
    const codes = windowsIn(window.tin.getSpec()).map((item) => item.panes[0]?.code);
    expect(codes).toEqual(["const a = 1;", "const b = 2;", "const b = 2;"]);
  });

  test("should paste no window from other text", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(TWO_WINDOWS);
    const clipboard = new DataTransfer();
    clipboard.setData("text/plain", "const c = 3;");

    // Act
    document.body.dispatchEvent(
      new ClipboardEvent("paste", { bubbles: true, clipboardData: clipboard }),
    );

    // Assert
    await expect.poll(windowCount).toBe(2);
  });

  test("should copy selected page text, not the selected window", async () => {
    // Arrange
    // The first window is selected after the start
    await mountApp();
    await page.getByRole("button", { name: "About and shortcuts" }).click();
    const command = document.querySelector("dialog.about pre")!;
    document.getSelection()!.selectAllChildren(command);
    const clipboard = new DataTransfer();
    const event = new ClipboardEvent("copy", {
      bubbles: true,
      cancelable: true,
      clipboardData: clipboard,
    });

    // Act
    command.dispatchEvent(event);

    // Assert
    expect(event.defaultPrevented).toBe(false);
    expect(clipboard.getData("text/plain")).toBe("");
  });
});

describe("open an image", () => {
  test("should open the spec of a dropped image", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(TWO_WINDOWS);
    const { dataUrl } = await window.tin.export({ format: "png", scale: 1 });
    const bytes = Uint8Array.from(atob(dataUrl.split(",")[1]!), (char) => char.charCodeAt(0));
    await window.tin.setSpec(DEFAULT_SPEC);
    const files = new DataTransfer();
    files.items.add(new File([bytes], "two.png", { type: "image/png" }));

    // Act
    window.dispatchEvent(new DragEvent("drop", { cancelable: true, dataTransfer: files }));

    // Assert
    await expect.poll(windowCount).toBe(2);
    await expect.element(codeField(2)).toHaveValue("const b = 2;");
  });
});

describe("author", () => {
  test("should link to the X account of the author and the source code", async () => {
    // Act
    await mountApp();

    // Assert
    await expect
      .element(page.getByRole("link", { name: "@zirkelc on X" }))
      .toHaveAttribute("href", "https://x.com/zirkelc");
    await expect
      .element(page.getByRole("link", { name: "Source code on GitHub" }))
      .toHaveAttribute("href", "https://github.com/zirkelc/tin.so");
  });
});

describe("about dialog", () => {
  test("should open from the toolbar with the shortcuts, the skill and the legal pages", async () => {
    // Arrange
    await mountApp();

    // Act
    await page.getByRole("button", { name: "About and shortcuts" }).click();

    // Assert
    const dialog = page.getByRole("dialog", { name: "About" });
    await expect.element(dialog).toBeVisible();
    await expect.element(dialog.getByRole("heading", { name: "Shortcuts" })).toBeVisible();
    await expect
      .element(dialog.getByRole("link", { name: "info@tin.so" }))
      .toHaveAttribute("href", "mailto:info@tin.so");
    await expect
      .element(dialog.getByRole("link", { name: "Privacy", exact: true }))
      .toHaveAttribute("href", "/privacy");
    await expect
      .element(dialog.getByRole("link", { name: "Legal", exact: true }))
      .toHaveAttribute("href", "/legal");
    await expect.element(dialog.getByText("npx skills add zirkelc/tin.so")).toBeVisible();
    await expect
      .element(dialog.getByText("/plugin install tin --marketplace zirkelc/tin.so"))
      .toBeVisible();
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Close");
  });

  test("should open with the ? key and close with Escape", async () => {
    // Arrange
    await mountApp();

    // Act
    await userEvent.keyboard("?");
    const opened = document.querySelector("dialog.about")?.hasAttribute("open");
    await userEvent.keyboard("{Escape}");

    // Assert
    expect(opened).toBe(true);
    await expect.element(page.getByRole("dialog", { name: "About" })).not.toBeInTheDocument();
  });

  test("should not open when ? is typed into the code", async () => {
    // Arrange
    await mountApp();

    // Act
    await userEvent.type(codeField(1, 1), "?");

    // Assert
    expect(document.querySelector("dialog.about")?.hasAttribute("open")).toBe(false);
  });
});

describe("site links", () => {
  test("should link to the pages of the languages and the themes from the sidebar", async () => {
    // Act
    await mountApp();

    // Assert
    await expect
      .element(page.getByRole("link", { name: "Languages" }))
      .toHaveAttribute("href", "/languages/");
    await expect
      .element(page.getByRole("link", { name: "Themes" }))
      .toHaveAttribute("href", "/themes/");
  });
});

describe("examples", () => {
  function languageTrigger(pane: number) {
    const fields = [...document.querySelectorAll(".field.select")].filter(
      (element) => element.querySelector(".field-label")?.textContent === "Language",
    );
    return fields[pane - 1]!.querySelector("button")!;
  }

  test("should show the example of a language that the user picks", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({
      layers: [{ type: "window", panes: [{ title: "main.ts", code: "" }] }],
    });
    languageTrigger(1).click();

    // Act
    await userEvent.fill(page.getByRole("textbox", { name: "Search Language" }), "python");
    await userEvent.keyboard("{Enter}");

    // Assert
    await expect.poll(async () => windowsIn(await specInUrl())[0]?.panes[0]?.title).toBe("main.py");
  });

  test("should find a language by its alias", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({
      layers: [{ type: "window", panes: [{ title: "main.ts", code: "" }] }],
    });
    languageTrigger(1).click();

    // Act
    await userEvent.fill(page.getByRole("textbox", { name: "Search Language" }), "bash");
    await userEvent.keyboard("{Enter}");

    // Assert
    await expect
      .poll(async () => windowsIn(await specInUrl())[0]?.panes[0]?.title)
      .toBe("deploy.sh");
  });

  test("should list the popular languages first, by name and without icons", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({
      layers: [{ type: "window", panes: [{ title: "main.ts", code: "" }] }],
    });

    // Act
    languageTrigger(1).click();

    // Assert
    const list = page.getByRole("listbox");
    await expect.element(list).toBeVisible();
    const options = [...list.element().querySelectorAll('[role="option"]')];
    const labels = options
      .slice(0, 3)
      .map((option) => option.querySelector(".select-value")?.textContent);
    const groups = [...list.element().querySelectorAll(".select-group")].map((g) => g.textContent);
    expect(labels).toEqual(["Auto (TypeScript)", "Plain Text", "TypeScript"]);
    expect(groups).toEqual(["Popular", "All languages"]);
    expect(list.element().querySelectorAll(".select-icon").length).toBe(0);
  });
});

describe("window toolbar", () => {
  test("should fit the window and its panes to the width of the code", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({
      layers: [
        {
          type: "window",
          width: 900,
          height: 500,
          panes: [
            { title: "a.ts", code: "const a = 1;", size: 400 },
            { title: "b.ts", code: "const b = 2;", size: 200 },
          ],
        },
      ],
    });

    // Act
    await page.getByRole("button", { name: "Fit the window to the code" }).click();

    // Assert
    await expect
      .poll(() => windowsIn(window.tin.getSpec())[0])
      .toEqual({
        // The code is narrower than the smallest window of the layout
        width: 269,
        panes: [
          { title: "a.ts", code: "const a = 1;" },
          { title: "b.ts", code: "const b = 2;" },
        ],
      });
  });
});

describe("pane sizes", () => {
  const THREE_PANES: SpecInput = {
    layers: [
      {
        type: "window",
        panes: [
          { title: "a.ts", code: "const a = 1;", size: 300 },
          { title: "b.ts", code: "const b = 2;", size: 420 },
          { title: "c.ts", code: "const c = 3;", size: 380 },
        ],
      },
    ],
  };
  const divider = () =>
    page.getByTitle("Drag to resize the panes. Double-click to fit them to the code.").first();
  // The pointer can still be at the place of the divider from the test before, and a hover there
  // does not move it, so no pointer event fires. It first goes to another control.
  const hoverDivider = async () => {
    await page.getByRole("button", { name: "Fit the window to the code" }).hover();
    await divider().hover();
  };

  test("should make the panes the same size with the toolbar button", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(THREE_PANES);

    // Act
    await page.getByRole("button", { name: "Make the panes the same size" }).click();

    // Assert
    await expect
      .poll(() => windowsIn(window.tin.getSpec())[0]?.panes.map((pane) => pane.size))
      .toEqual([367, 367, 366]);
  });

  test("should show the size of each pane when the pointer is on a divider", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(THREE_PANES);

    // Act
    await hoverDivider();

    // Assert
    await expect.element(page.getByText("300 px · 27%")).toBeVisible();
    await expect.element(page.getByText("420 px · 38%")).toBeVisible();
    await expect.element(page.getByText("380 px · 35%")).toBeVisible();
  });

  test("should hide the sizes when the pointer leaves the divider", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(THREE_PANES);
    await hoverDivider();
    await expect.element(page.getByText("300 px · 27%")).toBeVisible();

    // Act
    await page.getByRole("button", { name: "Fit the window to the code" }).hover();

    // Assert
    await expect.poll(() => page.getByText("300 px · 27%").elements().length).toBe(0);
  });

  test("should let the code field reach the edge where the image cuts off the code", async () => {
    // Arrange
    await mountApp();
    const long = "const result = await generateText({ model, tools, messages });";
    const spec: SpecInput = {
      layers: [
        {
          type: "window",
          panes: [
            { title: "a.ts", code: "const a = 1;", size: 300 },
            { title: "b.ts", code: long, size: 300 },
          ],
        },
      ],
    };

    // Act
    await window.tin.setSpec(spec);

    // Assert
    const clipEdge = () => {
      const svg = previewSvg();
      const clip = svg?.querySelector("#pane-0-1 rect");
      if (!svg || !clip) return undefined;
      const bounds = svg.getBoundingClientRect();
      const scale = bounds.width / svg.viewBox.baseVal.width;
      const right = Number(clip.getAttribute("x")) + Number(clip.getAttribute("width"));
      return Math.round(bounds.left + right * scale);
    };
    await expect.poll(clipEdge).toBeDefined();
    const field = codeField(1, 2).element().getBoundingClientRect();
    expect(Math.round(field.right)).toBe(clipEdge());
  });
});

describe("format code", () => {
  test("should keep the lines within the width of the pane", async () => {
    // Arrange
    const code = 'const user = {\n  id: 1,\n  name: "Ada",\n  email: "ada@example.com",\n};';
    await mountApp();
    await window.tin.setSpec({
      layers: [
        {
          type: "window",
          panes: [
            { title: "a.ts", code: "const a=1" },
            { title: "user.ts", code },
          ],
        },
      ],
    });

    // Act
    await page.getByRole("button", { name: "Format the code (⇧⌥F)" }).click();

    // Assert
    await expect
      .poll(() => windowsIn(window.tin.getSpec())[0]?.panes[0]?.code)
      .toBe("const a = 1;");
    expect(windowsIn(window.tin.getSpec())[0]?.panes[1]?.code).toBe(code);
  });

  test("should break the lines that are wider than a pane with a fixed size", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({
      layers: [
        {
          type: "window",
          panes: [
            { title: "a.ts", code: "const a = 1;", size: 300 },
            {
              title: "user.ts",
              code: 'const user = { id: 1, name: "Ada", email: "ada@example.com" };',
              size: 300,
            },
          ],
        },
      ],
    });

    // Act
    await page.getByRole("button", { name: "Format the code (⇧⌥F)" }).click();

    // Assert
    await expect
      .poll(() => windowsIn(window.tin.getSpec())[0]?.panes[1]?.code)
      .toBe('const user = {\n  id: 1,\n  name: "Ada",\n  email: "ada@example.com",\n};');
  });
});

describe("undo", () => {
  const padding = () => window.tin.getSpec().padding;

  test("should undo and redo a change with the keyboard", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({ padding: 64, layers: [{ type: "window", panes: [{ code: "a" }] }] });
    await page.getByRole("radio", { name: "32", exact: true }).click();
    await expect.poll(padding).toBe(32);

    // Act
    await userEvent.keyboard("{ControlOrMeta>}z{/ControlOrMeta}");
    await expect.poll(padding).toBe(64);
    await userEvent.keyboard("{ControlOrMeta>}{Shift>}z{/Shift}{/ControlOrMeta}");

    // Assert
    await expect.poll(padding).toBe(32);
  });

  test("should undo a change with the undo button", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({ padding: 64, layers: [{ type: "window", panes: [{ code: "a" }] }] });
    await page.getByRole("radio", { name: "32", exact: true }).click();
    await expect.poll(padding).toBe(32);

    // Act
    await page.getByRole("button", { name: "Undo" }).click();

    // Assert
    await expect.poll(padding).toBe(64);
    await expect.element(page.getByRole("button", { name: "Redo" })).toBeEnabled();
  });

  test("should bring back the code before a format with the keyboard in the code field", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({
      layers: [{ type: "window", panes: [{ title: "a.ts", code: "old" }] }],
    });
    await codeField(1).click();
    await userEvent.keyboard("{ControlOrMeta>}a{/ControlOrMeta}");
    await userEvent.keyboard("const a='x'");
    await expect.poll(() => windowsIn(window.tin.getSpec())[0]?.panes[0]?.code).toBe("const a='x'");
    await userEvent.keyboard("{Shift>}{Alt>}f{/Alt}{/Shift}");
    await expect
      .poll(() => windowsIn(window.tin.getSpec())[0]?.panes[0]?.code)
      .toBe('const a = "x";');

    // Act
    await userEvent.keyboard("{ControlOrMeta>}z{/ControlOrMeta}");

    // Assert
    await expect.element(codeField(1)).toHaveValue("const a='x'");
  });

  test("should bring back the code before a format with the undo button", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({
      layers: [{ type: "window", panes: [{ title: "a.ts", code: "old" }] }],
    });
    await codeField(1).click();
    await userEvent.keyboard("{ControlOrMeta>}a{/ControlOrMeta}");
    await userEvent.keyboard("const a='x'");
    await expect.poll(() => windowsIn(window.tin.getSpec())[0]?.panes[0]?.code).toBe("const a='x'");
    await page.getByRole("button", { name: "Format the code (⇧⌥F)" }).click();
    await expect
      .poll(() => windowsIn(window.tin.getSpec())[0]?.panes[0]?.code)
      .toBe('const a = "x";');

    // Act
    await page.getByRole("button", { name: "Undo" }).click();

    // Assert
    await expect.element(codeField(1)).toHaveValue("const a='x'");
  });

  test("should record no step for a theme that only showed as a preview", async () => {
    // Arrange
    await mountApp();
    await themeTrigger().click();
    await page.getByRole("option", { name: "Nord", exact: true }).hover();
    await expect.poll(() => window.tin.getSpec().theme).toBe("nord");

    // Act
    await page.getByRole("button", { name: "Close" }).click();

    // Assert
    await expect.poll(() => window.tin.getSpec().theme).not.toBe("nord");
    await expect.element(page.getByRole("button", { name: "Undo" })).toBeDisabled();
  });
});

describe("frame", () => {
  test("should show the size of a window that fits its code", async () => {
    // Arrange
    await mountApp();

    // Act
    await window.tin.setSpec({
      layers: [{ type: "window", panes: [{ title: "a.ts", code: "a" }] }],
    });

    // Assert
    const size = page.getByText("Size", { exact: true }).element().nextElementSibling;
    expect(size?.textContent).toBe("AutoFit");
    await expect
      .element(page.getByTitle("Make the window and its panes fit the code again"))
      .toBeDisabled();
  });

  test("should not offer to turn off the window of a window with a frame", async () => {
    // Arrange
    await mountApp();

    // Act
    await window.tin.setSpec({
      layers: [{ type: "window", panes: [{ title: "a.ts", code: "a" }] }],
    });

    // Assert
    await expect.element(page.getByRole("switch", { name: "Tabs", exact: true })).toBeVisible();
    expect(page.getByRole("switch", { name: "Window", exact: true }).elements().length).toBe(0);
  });

  test("should explain that the theme keeps the window of a window without a frame", async () => {
    // Arrange
    await mountApp();

    // Act
    await window.tin.setSpec({
      theme: "nord",
      layers: [{ type: "window", frame: false, panes: [{ title: "a.ts", code: "a" }] }],
    });

    // Assert
    await expect
      .element(
        page.getByText(
          "The theme Nord always shows the window, so the image ignores frame: false.",
        ),
      )
      .toBeVisible();
    expect(page.getByRole("switch", { name: "Window", exact: true }).elements().length).toBe(0);
  });
});

describe("help", () => {
  test("should underline a help term only while the side panel has the pointer or the focus", async () => {
    // Arrange
    await mountApp();
    const term = page.getByText("Padding", { exact: true });
    const underline = () => getComputedStyle(term.element()).textDecorationColor;
    await page.getByRole("button", { name: "Zoom in" }).hover();
    await expect.poll(underline).toBe("rgba(0, 0, 0, 0)");

    // Act
    await page.getByText("Theme", { exact: true }).hover();

    // Assert
    await expect.poll(underline).not.toBe("rgba(0, 0, 0, 0)");
  });

  test.each([
    ["Format", /shape of the image/],
    ["Padding", /space between the windows and the edge/],
    ["Mode", /dark or the light colors/],
    ["Opacity", /transparent background/],
    ["Tabs", /tab with the file name/],
    ["Style", /title bar has its own color/],
    ["Tab icon", /icon on the tab of this pane/],
  ])("should explain the setting %s", async (label, help) => {
    // Arrange
    await mountApp();

    // Act
    const term = page.getByText(label, { exact: true }).first();

    // Assert
    await expect.element(term).toHaveAccessibleDescription(help);
  });
});

describe("popover place", () => {
  const POPOVER: SpecInput = {
    layers: [
      {
        type: "window",
        panes: [
          {
            title: "a.ts",
            code: "const plans = 1;\nconst team = 2;",
            annotations: [{ line: 1, column: 7, code: "type Plans = number" }],
          },
        ],
      },
    ],
  };
  const annotation = () => windowsIn(window.tin.getSpec())[0]?.panes[0]?.annotations?.[0];
  const handle = () =>
    page.getByTitle("Drag to move the popover. Double-click to attach it to its line again.");

  test("should add a popover to a line without a selection", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({
      layers: [{ type: "window", panes: [{ title: "a.ts", code: "a\nb" }] }],
    });
    const field = codeField(1);
    // The zoom fits the new image first, so the field has its place only after it stops moving
    let last = "";
    await expect
      .poll(() => {
        const now = JSON.stringify(field.element().getBoundingClientRect());
        const stable = now === last;
        last = now;
        return stable;
      })
      .toBe(true);
    const box = field.element().getBoundingClientRect();
    await field.click({ button: "right", position: { x: 4, y: box.height * 0.75 } });

    // Act
    await page.getByRole("menuitem", { name: "Add popover" }).click();

    // Assert
    await expect
      .poll(() => windowsIn(window.tin.getSpec())[0]?.panes[0]?.annotations)
      .toEqual([{ line: 2, column: 1, code: "" }]);
  });

  test("should keep the popover when the text that it starts below changes", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(POPOVER);

    // Act
    await userEvent.fill(codeField(1), "const users = 1;\nconst team = 2;");

    // Assert
    await expect.poll(() => document.querySelectorAll(".handle-popover").length).toBe(1);
    expect(annotation()).toEqual({ line: 1, column: 7, code: "type Plans = number" });
  });

  test("should give the popover a fixed place when it is dragged", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(POPOVER);

    // Act
    await userEvent.dragAndDrop(handle(), codeField(1), {
      sourcePosition: { x: 20, y: 20 },
      targetPosition: { x: 200, y: 4 },
      force: true,
    });

    // Assert
    await expect
      .poll(() => annotation()?.x !== undefined && annotation()?.y !== undefined)
      .toBe(true);
    expect(annotation()?.offsetX).toBe(undefined);
    expect(annotation()?.line).toBe(1);
  });

  test("should attach a popover with a fixed place to its line again from its menu", async () => {
    // Arrange
    await mountApp();
    const pane = windowsIn(POPOVER)[0]!.panes[0]!;
    await window.tin.setSpec({
      layers: [
        {
          type: "window",
          panes: [{ ...pane, annotations: [{ ...pane.annotations![0]!, x: 200, y: 80 }] }],
        },
      ],
    });
    await handle().click({ button: "right", position: { x: 20, y: 20 }, force: true });

    // Act
    await page.getByRole("menuitem", { name: "Attach to line 1" }).click();

    // Assert
    await expect.poll(annotation).toEqual({ line: 1, column: 7, code: "type Plans = number" });
  });
});

describe("zoom", () => {
  test("should keep the zoom when an edit makes the image larger", async () => {
    // Arrange
    const code = `export const plans = ["free", "pro", "team", "enterprise", "custom"] as const satisfies Array<string>;`;
    await mountApp();
    await window.tin.setSpec({
      layers: [{ type: "window", panes: [{ title: "plans.ts", code }] }],
    });
    const value = page.getByTitle("Show the image at 100%");
    // The zoom fits the new image first, so the value counts only after it stops changing
    let last = "";
    await expect
      .poll(() => {
        const now = value.element().textContent ?? "";
        const stable = now.includes("%") && now === last;
        last = now;
        return stable;
      })
      .toBe(true);
    const before = value.element().textContent!;
    await page.getByRole("textbox", { name: "Code of window 1, pane 1" }).click();

    // Act
    await page.getByRole("button", { name: "Add a pane to the right" }).click();

    // Assert
    await expect.poll(() => windowsIn(window.tin.getSpec())[0]?.panes.length).toBe(2);
    await expect.poll(() => value.element().textContent, { timeout: 2_000 }).toBe(before);
  });

  test("should scroll to the left edge of an image that is wider than the stage", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({
      layers: [{ type: "window", panes: [{ title: "a.ts", code: "const a = 1;" }] }],
    });
    const stage = document.querySelector<HTMLElement>(".preview")!;
    const canvas = document.querySelector<HTMLElement>(".canvas")!;
    for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Zoom in" }).click();
    await expect.poll(() => canvas.offsetWidth > stage.clientWidth).toBe(true);

    // Act
    stage.scrollLeft = 0;

    // Assert
    const left = canvas.getBoundingClientRect().left - stage.getBoundingClientRect().left;
    expect(left).toBe(24);
  });

  test("should keep the middle of the image in the middle of the stage after a zoom", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({
      layers: [{ type: "window", panes: [{ title: "a.ts", code: "const a = 1;" }] }],
    });
    const stage = document.querySelector<HTMLElement>(".preview")!;
    const canvas = document.querySelector<HTMLElement>(".canvas")!;
    const offset = () => {
      const s = stage.getBoundingClientRect();
      const c = canvas.getBoundingClientRect();
      return Math.round(c.left + c.width / 2 - (s.left + stage.clientWidth / 2));
    };

    // Act
    for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Zoom in" }).click();
    await expect.poll(() => canvas.offsetWidth > stage.clientWidth).toBe(true);

    // Assert
    expect(Math.abs(offset()) <= 1).toBe(true);
  });
});

describe("canvas pan", () => {
  const zoomIn = async () => {
    await mountApp();
    await window.tin.setSpec({
      layers: [{ type: "window", panes: [{ title: "a.ts", code: "const a = 1;" }] }],
    });
    for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Zoom in" }).click();
    const stage = document.querySelector<HTMLElement>(".preview")!;
    await expect.poll(() => stage.scrollWidth > stage.clientWidth + 200).toBe(true);
    stage.scrollLeft = 0;
    stage.scrollTop = 0;
    return stage;
  };
  const dragOn = (stage: HTMLElement, button: number) => {
    const at = { clientX: 600, clientY: 400, button, pointerId: 1, bubbles: true };
    stage.dispatchEvent(new PointerEvent("pointerdown", at));
    window.dispatchEvent(new PointerEvent("pointermove", { ...at, clientX: 400, clientY: 300 }));
    window.dispatchEvent(new PointerEvent("pointerup", { ...at, clientX: 400, clientY: 300 }));
  };

  test("should scroll the zoomed canvas with a drag while Space is held", async () => {
    // Arrange
    const stage = await zoomIn();
    document.body.dispatchEvent(
      new KeyboardEvent("keydown", { code: "Space", key: " ", bubbles: true }),
    );

    // Act
    dragOn(stage, 0);
    document.body.dispatchEvent(
      new KeyboardEvent("keyup", { code: "Space", key: " ", bubbles: true }),
    );

    // Assert
    expect([stage.scrollLeft, stage.scrollTop]).toEqual([200, 100]);
  });

  test("should scroll the zoomed canvas with a drag in the hand tool", async () => {
    // Arrange
    const stage = await zoomIn();
    await page.getByRole("button", { name: "Hand (H)" }).click();

    // Act
    dragOn(stage, 0);

    // Assert
    expect([stage.scrollLeft, stage.scrollTop]).toEqual([200, 100]);
    await expect
      .element(page.getByRole("button", { name: "Hand (H)" }))
      .toHaveAttribute("aria-pressed", "true");
  });

  test("should switch between the select and the hand tool with V and H", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({
      layers: [{ type: "window", panes: [{ title: "a.ts", code: "const a = 1;" }] }],
    });

    // Act
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "h", bubbles: true }));
    await expect
      .element(page.getByRole("button", { name: "Hand (H)" }))
      .toHaveAttribute("aria-pressed", "true");
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "v", bubbles: true }));

    // Assert
    await expect
      .element(page.getByRole("button", { name: "Select (V)" }))
      .toHaveAttribute("aria-pressed", "true");
  });

  test("should scroll the zoomed canvas with a drag of the middle button", async () => {
    // Arrange
    const stage = await zoomIn();

    // Act
    dragOn(stage, 1);

    // Assert
    expect([stage.scrollLeft, stage.scrollTop]).toEqual([200, 100]);
  });
});

describe("style panel", () => {
  test("should give the selected code a custom text color", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({
      layers: [{ type: "window", panes: [{ title: "a.ts", code: "const a = 1;" }] }],
    });
    await codeField(1).click();
    await userEvent.keyboard(
      "{Home}{Shift>}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{/Shift}",
    );
    const panel = page.getByRole("toolbar", { name: "Text style" });
    await panel.getByRole("button", { name: "Text custom color" }).click();

    // Act
    await userEvent.fill(panel.getByRole("spinbutton", { name: "R" }), "0");
    await userEvent.fill(panel.getByRole("spinbutton", { name: "G" }), "128");
    await userEvent.fill(panel.getByRole("spinbutton", { name: "B" }), "255");

    // Assert
    await expect
      .poll(() => windowsIn(window.tin.getSpec())[0]?.panes[0]?.marks)
      .toEqual([{ line: 1, match: "const", occurrence: 1, color: "#0080ff" }]);
  });

  test("should color and style the selected text", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({
      layers: [{ type: "window", panes: [{ title: "a.ts", code: "const a = 1;" }] }],
    });
    await codeField(1).click();
    await userEvent.keyboard(
      "{Home}{Shift>}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{/Shift}",
    );
    const panel = page.getByRole("toolbar", { name: "Text style" });
    await expect.element(panel).toBeVisible();

    // Act
    await panel.getByRole("button", { name: "Text Red" }).click();
    await panel.getByRole("button", { name: "Bold" }).click();

    // Assert
    await expect
      .poll(() => windowsIn(window.tin.getSpec())[0]?.panes[0]?.marks)
      .toEqual([
        { line: 1, match: "const", occurrence: 1, color: "#f43f5e" },
        { line: 1, match: "const", occurrence: 1, style: "strong" },
      ]);
    await expect
      .element(panel.getByRole("button", { name: "Bold" }))
      .toHaveAttribute("aria-pressed", "true");
  });

  test("should show a fill color that is not in the palette as a pressed swatch", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({
      layers: [
        {
          type: "window",
          panes: [
            {
              title: "a.ts",
              code: "const a = 1;",
              marks: [{ line: 1, match: "const", background: "#f8514940" }],
            },
          ],
        },
      ],
    });
    await codeField(1).click();

    // Act
    await userEvent.keyboard(
      "{Home}{Shift>}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{/Shift}",
    );

    // Assert
    const fill = page
      .getByRole("toolbar", { name: "Text style" })
      .getByRole("group", { name: "Fill" });
    await expect
      .element(fill.getByRole("button", { name: "Fill #f8514940" }))
      .toHaveAttribute("aria-pressed", "true");
    await expect
      .element(fill.getByRole("button", { name: "No fill color" }))
      .toHaveAttribute("aria-pressed", "false");
  });

  test("should clear the styles and colors of the selected text", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({
      layers: [
        {
          type: "window",
          panes: [
            {
              title: "a.ts",
              code: "const a = 1;",
              marks: [{ line: 1, match: "const", style: "strong", color: "#f43f5e" }],
            },
          ],
        },
      ],
    });
    await codeField(1).click();
    await userEvent.keyboard(
      "{Home}{Shift>}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{/Shift}",
    );

    // Act
    await page
      .getByRole("toolbar", { name: "Text style" })
      .getByRole("button", { name: "Clear" })
      .click();

    // Assert
    await expect.poll(() => windowsIn(window.tin.getSpec())[0]?.panes[0]?.marks).toEqual([]);
  });

  test("should color and style the selected text of a popover", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({
      layers: [
        {
          type: "window",
          panes: [
            {
              title: "a.ts",
              code: "const plans = 1;",
              annotations: [{ line: 1, match: "plans", code: "type Plans = number" }],
            },
          ],
        },
      ],
    });
    await page.getByRole("textbox", { name: "Code of popover 1 of window 1, pane 1" }).click();
    await userEvent.keyboard(
      "{Home}{Shift>}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{/Shift}",
    );
    const panel = page.getByRole("toolbar", { name: "Text style" });

    // Act
    await panel.getByRole("button", { name: "Fill Yellow" }).click();
    await userEvent.keyboard("{Control>}b{/Control}");

    // Assert
    await expect
      .poll(() => windowsIn(window.tin.getSpec())[0]?.panes[0]?.annotations?.[0]?.marks)
      .toEqual([
        { line: 1, match: "type", occurrence: 1, background: "#fcd34d40" },
        { line: 1, match: "type", occurrence: 1, style: "strong" },
      ]);
    expect(windowsIn(window.tin.getSpec())[0]?.panes[0]?.marks).toBe(undefined);
  });

  test("should select a word of a popover that is not selected with one double-click", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({
      layers: [
        {
          type: "window",
          panes: [
            {
              title: "a.ts",
              code: "const plans = 1;",
              annotations: [{ line: 1, match: "plans", code: "type Plans = number" }],
            },
          ],
        },
      ],
    });
    const popover = page.getByRole("textbox", { name: "Code of popover 1 of window 1, pane 1" });

    // Act
    await popover.dblClick({ position: { x: 4, y: 4 } });

    // Assert
    await expect.element(page.getByRole("toolbar", { name: "Text style" })).toBeVisible();
    const field = popover.element() as HTMLTextAreaElement;
    expect(field.value.slice(field.selectionStart, field.selectionEnd)).toBe("type");
  });

  test("should hide the panel when a click in the code clears the selection", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({
      layers: [{ type: "window", panes: [{ title: "a.ts", code: "const a = 1;" }] }],
    });
    await codeField(1).click();
    await userEvent.keyboard("{Home}{Shift>}{End}{/Shift}");
    const panel = page.getByRole("toolbar", { name: "Text style" });
    await expect.element(panel).toBeVisible();

    // Act
    await codeField(1).click({ position: { x: 20, y: 8 } });

    // Assert
    const field = codeField(1).element() as HTMLTextAreaElement;
    expect(field.selectionStart).toBe(field.selectionEnd);
    await expect.element(panel).not.toBeInTheDocument();
  });

  test("should hide the panel without a selection", async () => {
    // Act
    await mountApp();
    await codeField(1).click();

    // Assert
    await expect.element(page.getByRole("toolbar", { name: "Text style" })).not.toBeInTheDocument();
  });
});

describe("wavy line", () => {
  test("should draw a wavy line below the selected text", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({
      layers: [{ type: "window", panes: [{ title: "a.ts", code: "save(user);" }] }],
    });
    await codeField(1).click();
    await userEvent.keyboard(
      "{Home}{Shift>}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{/Shift}",
    );
    const panel = page.getByRole("toolbar", { name: "Text style" });

    // Act
    await panel.getByRole("button", { name: "Wavy" }).click();

    // Assert
    await expect
      .poll(() => windowsIn(window.tin.getSpec())[0]?.panes[0]?.marks)
      .toEqual([{ line: 1, match: "save", occurrence: 1, style: "wavy" }]);
  });
});

describe("title bar group", () => {
  const group = () => page.getByRole("group", { name: "Title bar" });

  test("should keep the title, the controls and the style of the title bar together", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({
      layers: [{ type: "window", panes: [{ title: "a.ts", code: "x" }] }],
    });

    // Act
    await group().getByRole("radio", { name: "Colors" }).click();
    await group().getByRole("radio", { name: "Solid" }).click();
    await group().getByRole("textbox", { name: "Title" }).fill("api");

    // Assert
    await expect
      .poll(() => {
        const { controls, titleBar, title } = windowsIn(window.tin.getSpec())[0]!;
        return { controls, titleBar, title };
      })
      .toEqual({ controls: "color", titleBar: "solid", title: "api" });
  });

  test("should remove the title bar with its switch and hide its settings", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({
      layers: [{ type: "window", panes: [{ title: "a.ts", code: "x" }] }],
    });

    // Act
    await group().getByRole("switch", { name: "Title bar" }).click();

    // Assert
    await expect.poll(() => windowsIn(window.tin.getSpec())[0]?.titleBar).toBe(false);
    await expect.element(group().getByRole("radio", { name: "Colors" })).not.toBeInTheDocument();
  });
});

describe("code context menu", () => {
  test("should keep the selected text when the menu opens and closes", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({
      layers: [{ type: "window", panes: [{ title: "a.ts", code: "const a = 1;" }] }],
    });
    const field = codeField(1);
    await field.click();
    await userEvent.keyboard("{Home}{Shift>}{End}{/Shift}");
    const element = field.element() as HTMLTextAreaElement;

    // Act
    await field.click({ button: "right", position: { x: 30, y: 10 } });
    const open = [element.selectionStart, element.selectionEnd, document.activeElement === element];
    await expect.element(page.getByRole("menuitem", { name: "Add popover" })).toBeVisible();
    await userEvent.keyboard("{Escape}");

    // Assert
    expect(open).toEqual([0, 12, true]);
    expect([element.selectionStart, element.selectionEnd]).toEqual([0, 12]);
    await expect.poll(() => document.activeElement).toBe(element);
  });
});

describe("highlight submenu", () => {
  const openSubmenu = async () => {
    await codeField(1).click({ button: "right" });
    await page.getByRole("menuitem", { name: /^Highlight line/ }).click();
  };

  test("should highlight the line of the caret in the color of the submenu", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({
      layers: [{ type: "window", panes: [{ title: "a.ts", code: "a\nb" }] }],
    });
    await openSubmenu();

    // Act
    await page.getByRole("menuitemcheckbox", { name: "Red" }).click();

    // Assert
    await expect
      .poll(() => windowsIn(window.tin.getSpec())[0]?.panes[0]?.highlight)
      .toEqual([{ lines: expect.any(Number), color: "#f85149" }]);
  });

  test("should check the color of the highlight and remove it", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({
      layers: [
        {
          type: "window",
          panes: [{ title: "a.ts", code: "a", highlight: [{ lines: 1, color: "#388bfd" }] }],
        },
      ],
    });
    await openSubmenu();
    await expect
      .element(page.getByRole("menuitemcheckbox", { name: /Blue$/ }))
      .toHaveAttribute("aria-checked", "true");

    // Act
    await page.getByRole("menuitem", { name: "Remove highlight" }).click();

    // Assert
    await expect.poll(() => windowsIn(window.tin.getSpec())[0]?.panes[0]?.highlight).toEqual([]);
  });
});

describe("style panel preview", () => {
  const selectSave = async () => {
    await mountApp();
    await window.tin.setSpec({
      layers: [{ type: "window", panes: [{ title: "a.ts", code: "save(user);" }] }],
    });
    await codeField(1).click();
    await userEvent.keyboard(
      "{Home}{Shift>}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{/Shift}",
    );
    return page.getByRole("toolbar", { name: "Text style" });
  };
  const marks = () => windowsIn(window.tin.getSpec())[0]?.panes[0]?.marks ?? [];

  test("should show a style in the image while the pointer is on its button", async () => {
    // Arrange
    const panel = await selectSave();

    // Act
    await panel.getByRole("button", { name: "Wavy" }).hover();

    // Assert
    await expect.poll(marks).toEqual([{ line: 1, match: "save", occurrence: 1, style: "wavy" }]);
    await expect
      .element(panel.getByRole("button", { name: "Wavy" }))
      .toHaveAttribute("aria-pressed", "false");
  });

  test("should remove the preview when the pointer leaves the button", async () => {
    // Arrange
    const panel = await selectSave();
    await panel.getByRole("button", { name: "Text Red" }).hover();
    await expect.poll(() => marks().length).toBe(1);

    // Act
    await panel.getByRole("button", { name: "Text Red" }).unhover();

    // Assert
    await expect.poll(marks).toEqual([]);
  });

  test("should put the marks back after the pointer moves over two buttons", async () => {
    // Arrange
    const panel = await selectSave();
    await panel.getByRole("button", { name: "Text Red" }).hover();
    await expect.poll(() => marks().length).toBe(1);

    // Act
    await panel.getByRole("button", { name: "Text Blue", exact: true }).hover();
    await panel.getByRole("button", { name: "Text Blue", exact: true }).unhover();

    // Assert
    await expect.poll(marks).toEqual([]);
  });

  test("should keep the style after a click on the button under the pointer", async () => {
    // Arrange
    const panel = await selectSave();

    // Act
    await panel.getByRole("button", { name: "Wavy" }).click();
    await panel.getByRole("button", { name: "Wavy" }).unhover();

    // Assert
    await expect.poll(marks).toEqual([{ line: 1, match: "save", occurrence: 1, style: "wavy" }]);
    await expect
      .element(panel.getByRole("button", { name: "Wavy" }))
      .toHaveAttribute("aria-pressed", "true");
  });
});

describe("highlight submenu twice", () => {
  test("should keep the color of the first line when a second line gets another color", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({
      layers: [{ type: "window", panes: [{ title: "a.ts", code: "a\nb" }] }],
    });
    const field = codeField(1);
    // The zoom fits the new image first, so the field has its place only after it stops moving
    let last = "";
    await expect
      .poll(() => {
        const now = JSON.stringify(field.element().getBoundingClientRect());
        const stable = now === last;
        last = now;
        return stable;
      })
      .toBe(true);
    const box = field.element().getBoundingClientRect();
    const pick = async (y: number, color: RegExp) => {
      await field.click({ button: "right", position: { x: 20, y } });
      await page.getByRole("menuitem", { name: /^Highlight line/ }).click();
      await page.getByRole("menuitemcheckbox", { name: color }).click();
    };

    // Act
    await pick(box.height * 0.25, /Blue$/);
    await pick(box.height * 0.75, /Red$/);

    // Assert
    await expect
      .poll(() => windowsIn(window.tin.getSpec())[0]?.panes[0]?.highlight)
      .toEqual([
        { lines: 1, color: "#388bfd" },
        { lines: 2, color: "#f85149" },
      ]);
  });
});

describe("highlight submenu preview", () => {
  const openSubmenu = async () => {
    await mountApp();
    await window.tin.setSpec({
      layers: [{ type: "window", panes: [{ title: "a.ts", code: "a" }] }],
    });
    await codeField(1).click({ button: "right" });
    await page.getByRole("menuitem", { name: /^Highlight line/ }).click();
  };
  const highlight = () => windowsIn(window.tin.getSpec())[0]?.panes[0]?.highlight ?? [];
  const red = () => page.getByRole("menuitemcheckbox", { name: /Red$/ });

  test("should show the color on the line while the pointer is on it", async () => {
    // Arrange
    await openSubmenu();

    // Act
    await red().hover();

    // Assert
    await expect.poll(highlight).toEqual([{ lines: 1, color: "#f85149" }]);
    await expect.element(red()).toHaveAttribute("aria-checked", "false");
  });

  test("should put the highlight back when the pointer leaves the color", async () => {
    // Arrange
    await openSubmenu();
    await red().hover();
    await expect.poll(() => highlight().length).toBe(1);

    // Act
    await page.getByRole("menuitemcheckbox", { name: /Theme color$/ }).hover();
    await page.getByRole("menuitemcheckbox", { name: /Theme color$/ }).unhover();

    // Assert
    await expect.poll(highlight).toEqual([]);
  });

  test("should put the highlight back when the menu closes during a preview", async () => {
    // Arrange
    await openSubmenu();
    await red().hover();
    await expect.poll(() => highlight().length).toBe(1);

    // Act
    await userEvent.keyboard("{Escape}");

    // Assert
    await expect.poll(highlight).toEqual([]);
  });
});

describe("texts", () => {
  const ONE_WINDOW: SpecInput = {
    layers: [{ type: "window", panes: [{ title: "a.ts", code: "const a = 1;" }] }],
  };

  test("should add a title above the windows and edit it in the image", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(ONE_WINDOW);

    // Act
    await page.getByRole("button", { name: "Add text" }).click();
    await expect.element(page.getByRole("textbox", { name: "Text 1" })).toHaveFocus();
    await userEvent.keyboard("Lambdas");
    await userEvent.keyboard("{Enter}");

    // Assert
    await expect
      .poll(async () => textsIn(await specInUrl())?.map((text) => text.text))
      .toEqual(["Lambdas"]);
    await expect.poll(() => previewSvg()?.textContent?.includes("Lambdas")).toBe(true);
  });

  test("should keep a new title in the center of the image while it is typed", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({ ...ONE_WINDOW, width: 800, height: 600 });
    await page.getByRole("button", { name: "Add text" }).click();
    await expect.element(page.getByRole("textbox", { name: "Text 1" })).toHaveFocus();

    // Act
    await userEvent.keyboard("{ControlOrMeta>}a{/ControlOrMeta}Lambdas");
    await userEvent.keyboard("{Enter}");

    // Assert
    // Each typed key rounds the place to whole pixels, so the center can be up to 1 px off
    const width = measureText("Lambdas", 32, getSansFont("inter"), 600);
    await expect.poll(async () => textsIn(await specInUrl())?.[0]?.text).toBe("Lambdas");
    const x = textsIn(window.tin.getSpec())![0]!.x!;
    expect(Math.abs(x + width / 2 - 400) <= 1).toBe(true);
  });

  test("should center the selected text in the image with its toolbar", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({
      ...ONE_WINDOW,
      width: 800,
      height: 600,
      layers: [{ type: "text", text: "Lambdas", x: 10, y: 10 }],
    });
    await page.getByRole("button", { name: "Text 1: Lambdas" }).click();

    // Act
    await page
      .getByRole("toolbar", { name: "Tools of text 1" })
      .getByRole("button", { name: "Center vertically" })
      .click();

    // Assert
    await expect.poll(async () => textsIn(await specInUrl())?.[0]?.y).toBe(280);
  });

  test("should remove the selected text with Backspace", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({ layers: [...ONE_WINDOW.layers, { type: "text", text: "Lambdas" }] });
    await page.getByRole("button", { name: "Text 1: Lambdas" }).click();

    // Act
    await userEvent.keyboard("{Backspace}");

    // Assert
    await expect.poll(async () => textsIn(await specInUrl())).toEqual([]);
  });
});

describe("layer settings", () => {
  const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"/>';
  const WIDE = '<svg xmlns="http://www.w3.org/2000/svg" width="90" height="10"/>';
  const SETTINGS: SpecInput = {
    layers: [
      { type: "window", x: 100, y: 100, panes: [{ title: "a.ts", code: "const a = 1;" }] },
      { type: "image", src: `data:image/svg+xml;base64,${btoa(SVG)}`, x: 200, y: 10, height: 20 },
      { type: "text", text: "Title", x: 10, y: 10 },
    ],
  };
  const row = (name: string) =>
    [...document.querySelectorAll<HTMLElement>(".layer-row")].find(
      (item) => item.textContent === name,
    )!;

  test("should change the text and the size of a text from its row in the layer list", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(SETTINGS);
    await expect.poll(() => document.querySelectorAll(".layer-row").length).toBe(2);
    row("Title").click();
    const settings = page.getByRole("group", { name: "Settings of text 1" });

    // Act
    await userEvent.fill(settings.getByRole("textbox", { name: "Text" }), "Hello\nworld");
    await userEvent.fill(settings.getByRole("spinbutton", { name: "Size" }), "48");

    // Assert
    await expect
      .poll(() => textsIn(window.tin.getSpec())?.map((text) => [text.text, text.size]))
      .toEqual([["Hello\nworld", 48]]);
  });

  test("should give a text a margin at a point of the image edge, and a free place again", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(SETTINGS);
    await expect.poll(() => document.querySelectorAll(".layer-row").length).toBe(2);
    row("Title").click();
    const settings = page.getByRole("group", { name: "Settings of text 1" });
    await settings.getByRole("radio", { name: "Top center" }).click();
    await expect.poll(() => textsIn(window.tin.getSpec())).toEqual([{ text: "Title" }]);

    // Act
    await settings.getByRole("spinbutton", { name: "Margin" }).fill("40");
    await userEvent.keyboard("{Enter}");
    await expect.poll(() => textsIn(window.tin.getSpec())).toEqual([{ text: "Title", margin: 40 }]);
    await settings.getByRole("radio", { name: "Free place" }).click();

    // Assert
    await expect
      .poll(() => {
        const [text] = textsIn(window.tin.getSpec()) ?? [];
        return [text?.position, text?.margin, typeof text?.x, typeof text?.y];
      })
      .toEqual([undefined, undefined, "number", "number"]);
  });

  test("should name the font, weight and align controls of a text", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(SETTINGS);
    await expect.poll(() => document.querySelectorAll(".layer-row").length).toBe(2);

    // Act
    row("Title").click();

    // Assert
    const settings = page.getByRole("group", { name: "Settings of text 1" });
    await expect
      .element(settings.getByRole("button", { name: "Font Inter", exact: true }))
      .toBeVisible();
    await expect
      .element(settings.getByRole("button", { name: "Weight Semibold", exact: true }))
      .toBeVisible();
    await expect.element(settings.getByRole("radio", { name: "Align center" })).toBeVisible();
  });

  test("should put a text at a point of the image edge from its settings", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(SETTINGS);
    await expect.poll(() => document.querySelectorAll(".layer-row").length).toBe(2);
    row("Title").click();
    const settings = page.getByRole("group", { name: "Settings of text 1" });

    // Act
    await settings.getByRole("radio", { name: "Bottom right" }).click();

    // Assert
    await expect
      .poll(() => textsIn(window.tin.getSpec()))
      .toEqual([{ text: "Title", position: "bottom-right" }]);
    await expect
      .element(settings.getByRole("radio", { name: "Bottom right" }))
      .toHaveAttribute("aria-checked", "true");
  });

  test("should take a size that is typed one key at a time", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(SETTINGS);
    await expect.poll(() => document.querySelectorAll(".layer-row").length).toBe(2);
    row("Title").click();
    const field = page
      .getByRole("group", { name: "Settings of text 1" })
      .getByRole("spinbutton", { name: "Size" });
    await field.click();
    await userEvent.keyboard("{ControlOrMeta>}a{/ControlOrMeta}");

    // Act
    await userEvent.keyboard("16");
    await userEvent.keyboard("{Tab}");

    // Assert
    await expect.poll(() => textsIn(window.tin.getSpec())?.[0]?.size).toBe(16);
  });

  test("should give a typed size that is too small the smallest size when the field is left", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(SETTINGS);
    await expect.poll(() => document.querySelectorAll(".layer-row").length).toBe(2);
    row("Title").click();
    const field = page
      .getByRole("group", { name: "Settings of text 1" })
      .getByRole("spinbutton", { name: "Size" });
    await field.click();
    await userEvent.keyboard("{ControlOrMeta>}a{/ControlOrMeta}");

    // Act
    await userEvent.keyboard("3");
    await userEvent.keyboard("{Tab}");

    // Assert
    await expect.poll(() => textsIn(window.tin.getSpec())?.[0]?.size).toBe(8);
    await expect.element(field).toHaveValue(8);
  });

  test("should keep the fields of an open layer out of the row drag, so that a drag selects their text", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(SETTINGS);
    await expect.poll(() => document.querySelectorAll(".layer-row").length).toBe(2);

    // Act
    row("Title").click();

    // Assert
    const field = page
      .getByRole("group", { name: "Settings of text 1" })
      .getByRole("textbox", { name: "Text" });
    await expect.element(field).toBeVisible();
    expect(field.element().closest('[draggable="true"]')).toBe(null);
    expect(row("Title").closest('[draggable="true"]')).not.toBe(null);
  });

  test("should show the whole color list of a text in its settings", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(SETTINGS);
    await expect.poll(() => document.querySelectorAll(".layer-row").length).toBe(2);
    row("Title").click();
    const settings = page.getByRole("group", { name: "Settings of text 1" });

    // Act
    await settings.getByRole("button", { name: /^Text color/ }).click();

    // Assert
    const list = page.getByRole("dialog", { name: "Text colors" });
    await expect.element(list).toBeVisible();
    const box = list.element().getBoundingClientRect();
    const corner = document.elementFromPoint(box.right - 4, box.top + 4);
    expect(list.element().contains(corner)).toBe(true);
  });

  test("should give a text a custom color from the color picker", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(SETTINGS);
    await expect.poll(() => document.querySelectorAll(".layer-row").length).toBe(2);
    row("Title").click();
    await page
      .getByRole("group", { name: "Settings of text 1" })
      .getByRole("button", { name: /^Text color/ })
      .click();
    const colors = page.getByRole("dialog", { name: "Text colors" });
    await colors.getByRole("radio", { name: "Custom" }).click();

    // Act
    await userEvent.fill(colors.getByRole("spinbutton", { name: "R" }), "255");
    await userEvent.fill(colors.getByRole("spinbutton", { name: "G" }), "0");
    await userEvent.fill(colors.getByRole("spinbutton", { name: "B" }), "0");

    // Assert
    await expect.poll(() => textsIn(window.tin.getSpec())?.[0]?.color).toBe("#ff0000");
  });

  test("should close the color list of the settings when the toolbar opens its own", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(SETTINGS);
    await expect.poll(() => document.querySelectorAll(".layer-row").length).toBe(2);
    row("Title").click();
    await page
      .getByRole("group", { name: "Settings of text 1" })
      .getByRole("button", { name: /^Text color/ })
      .click();

    // Act
    await page
      .getByRole("toolbar", { name: "Tools of text 1" })
      .getByRole("button", { name: "Text color" })
      .click();

    // Assert
    await expect.poll(() => document.querySelectorAll(".color-popover").length).toBe(1);
  });

  test("should replace the file of an image and keep its place and height", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(SETTINGS);
    await expect.poll(() => document.querySelectorAll(".layer-row").length).toBe(2);
    row("Image 1").click();
    const settings = page.getByRole("group", { name: "Settings of image 1" });

    // Act
    await settings
      .getByLabelText("Replacement image file")
      .upload(new File([WIDE], "wide.svg", { type: "image/svg+xml" }));

    // Assert
    await expect
      .poll(() => imagesIn(window.tin.getSpec()))
      .toEqual([{ src: `data:image/svg+xml;base64,${btoa(WIDE)}`, x: 200, y: 10, height: 20 }]);
  });

  test("should set the width of an image and let the height follow its ratio", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(SETTINGS);
    await expect.poll(() => document.querySelectorAll(".layer-row").length).toBe(2);
    row("Image 1").click();
    const settings = page.getByRole("group", { name: "Settings of image 1" });

    // Act
    await userEvent.fill(settings.getByRole("spinbutton", { name: "Width" }), "80");

    // Assert
    await expect
      .poll(() => imagesIn(window.tin.getSpec())?.map((image) => [image.width, image.height]))
      .toEqual([[80, undefined]]);
    await expect.element(settings.getByRole("spinbutton", { name: "Height" })).toHaveValue(40);
  });

  test("should open the file picker with a double-click on an image", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(SETTINGS);
    await expect
      .poll(() => document.querySelector(".handle-layer[aria-label='Image 1']"))
      .not.toBe(null);
    const opened: Array<string | null> = [];
    vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(function (
      this: HTMLInputElement,
    ) {
      opened.push(this.getAttribute("aria-label"));
    });

    // Act
    document
      .querySelector(".handle-layer[aria-label='Image 1']")!
      .dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));

    // Assert
    expect(opened).toEqual(["Replacement image file"]);
  });

  test("should load an image from the URL in the settings of an image", async () => {
    // Arrange
    const url = "https://example.com/wide.svg";
    stubImageServer(() => new Response(WIDE, { headers: { "content-type": "image/svg+xml" } }));
    await mountApp();
    await window.tin.setSpec(SETTINGS);
    await expect.poll(() => document.querySelectorAll(".layer-row").length).toBe(2);
    row("Image 1").click();
    const settings = page.getByRole("group", { name: "Settings of image 1" });

    // Act
    await userEvent.fill(settings.getByRole("textbox", { name: "Image URL" }), url);
    await userEvent.keyboard("{Enter}");

    // Assert
    await expect.poll(() => imagesIn(window.tin.getSpec())?.[0]?.src).toBe(url);
    await expect
      .poll(() => document.querySelector(`image[href="data:image/svg+xml;base64,${btoa(WIDE)}"]`))
      .not.toBe(null);
  });

  test("should ask for a download when the server of an image URL does not allow the load", async () => {
    // Arrange
    stubImageServer(() => {
      throw new TypeError("Failed to fetch");
    });
    await mountApp();
    await window.tin.setSpec(SETTINGS);
    await expect.poll(() => document.querySelectorAll(".layer-row").length).toBe(2);
    row("Image 1").click();
    const settings = page.getByRole("group", { name: "Settings of image 1" });

    // Act
    await userEvent.fill(
      settings.getByRole("textbox", { name: "Image URL" }),
      "https://example.com/logo.png",
    );
    await userEvent.keyboard("{Enter}");

    // Assert
    await expect
      .element(
        page.getByText(
          "Could not load the image from example.com. Download the image, then upload the file.",
        ),
      )
      .toBeVisible();
  });
});

describe("image layers", () => {
  const ONE_WINDOW: SpecInput = {
    layers: [{ type: "window", panes: [{ title: "a.ts", code: "const a = 1;" }] }],
  };
  const SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><rect width="40" height="20" fill="#f00"/></svg>';
  const SVG_URL = `data:image/svg+xml;base64,${btoa(SVG)}`;

  test("should add an image file from the button in the middle of the image", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(ONE_WINDOW);

    // Act
    await page
      .getByLabelText("Image file")
      .upload(new File([SVG], "logo.svg", { type: "image/svg+xml" }));

    // Assert
    const { width, height } = previewSvg()!.viewBox.baseVal;
    await expect
      .poll(async () => imagesIn(await specInUrl())?.map((image) => [image.x, image.y]))
      .toEqual([[Math.round(width / 2 - 20), Math.round(height / 2 - 10)]]);
    await expect
      .poll(async () => imagesIn(window.tin.getSpec())?.map((image) => [image.src, image.height]))
      .toEqual([[SVG_URL, 20]]);
    await expect.element(page.getByRole("toolbar", { name: "Tools of image 1" })).toBeVisible();
  });

  test("should add an image file that is dropped outside the canvas", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(ONE_WINDOW);
    const files = new DataTransfer();
    files.items.add(new File([SVG], "logo.svg", { type: "image/svg+xml" }));

    // Act
    page
      .getByRole("heading", { name: "Layers" })
      .element()
      .dispatchEvent(
        new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: files }),
      );

    // Assert
    await expect
      .poll(async () => imagesIn(window.tin.getSpec())?.map((image) => [image.src, image.height]))
      .toEqual([[SVG_URL, 20]]);
  });

  test("should add a text and an image from the add menu of the layer list", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(ONE_WINDOW);

    // Act
    await page.getByRole("button", { name: "Add layer" }).click();
    await page.getByRole("menuitem", { name: "Text" }).click();
    await page.getByRole("button", { name: "Add layer" }).click();
    // The file input can mount again while the text renders, so the document catches its click
    const opened = new Promise<void>((resolve) => {
      const onClick = (event: MouseEvent) => {
        if (!(event.target as Element).matches('input[aria-label="Image file"]')) return;
        event.preventDefault();
        document.removeEventListener("click", onClick, true);
        resolve();
      };
      document.addEventListener("click", onClick, true);
    });
    await page.getByRole("menuitem", { name: "Image" }).click();

    // Assert
    await expect.poll(async () => textsIn(await specInUrl())?.length).toBe(1);
    await opened;
  });

  test("should upload an image as the background in the custom tab of the background panel", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(ONE_WINDOW);
    await page.getByRole("button", { name: /^Background:/ }).click();
    await page
      .getByRole("dialog", { name: "Background" })
      .getByRole("button", { name: "Custom" })
      .click();

    // Act
    await page
      .getByLabelText("Background image file")
      .upload(new File([SVG], "photo.svg", { type: "image/svg+xml" }));

    // Assert
    await expect.poll(async () => window.tin.getSpec().background?.image).toBe(SVG_URL);
    await expect.element(page.getByRole("button", { name: "Background: Image" })).toBeVisible();
  });

  test("should add a pasted image file", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(ONE_WINDOW);
    const clipboard = new DataTransfer();
    clipboard.items.add(new File([SVG], "logo.svg", { type: "image/svg+xml" }));

    // Act
    document.body.dispatchEvent(
      new ClipboardEvent("paste", { bubbles: true, clipboardData: clipboard }),
    );

    // Assert
    await expect
      .poll(async () => imagesIn(window.tin.getSpec())?.map((image) => [image.src, image.height]))
      .toEqual([[SVG_URL, 20]]);
  });

  test("should paste a copied text as a new text", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({
      ...ONE_WINDOW,
      layers: [...ONE_WINDOW.layers, { type: "text", text: "Title", x: 10, y: 10 }],
    });
    await page.getByRole("button", { name: "Text 1: Title" }).click();
    const clipboard = new DataTransfer();
    document.body.dispatchEvent(
      new ClipboardEvent("copy", { bubbles: true, clipboardData: clipboard }),
    );

    // Act
    document.body.dispatchEvent(
      new ClipboardEvent("paste", { bubbles: true, clipboardData: clipboard }),
    );

    // Assert
    await expect
      .poll(async () => textsIn(await specInUrl()))
      .toEqual([
        { text: "Title", x: 10, y: 10 },
        { text: "Title", x: 34, y: 34 },
      ]);
  });

  test("should paste a copied group of a window, a text and an image", async () => {
    // Arrange
    const svg = btoa('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"/>');
    const logo = `data:image/svg+xml;base64,${svg}`;
    await mountApp();
    await window.tin.setSpec({
      width: 900,
      height: 600,
      layers: [
        { type: "window", x: 40, y: 40, panes: [{ title: "a.ts", code: "const a = 1;" }] },
        { type: "image", src: logo, x: 700, y: 450 },
        { type: "text", text: "Title", x: 400, y: 20 },
      ],
    });
    await page.getByRole("button", { name: "Text 1: Title" }).click();
    await userEvent.keyboard("{ControlOrMeta>}a{/ControlOrMeta}");
    const clipboard = new DataTransfer();
    document.body.dispatchEvent(
      new ClipboardEvent("copy", { bubbles: true, clipboardData: clipboard }),
    );

    // Act
    document.body.dispatchEvent(
      new ClipboardEvent("paste", { bubbles: true, clipboardData: clipboard }),
    );

    // Assert
    await expect.poll(() => windowsIn(window.tin.getSpec()).length).toBe(2);
    const spec = window.tin.getSpec();
    expect(windowsIn(spec).map((item) => [item.x, item.y])).toEqual([
      [40, 40],
      [64, 64],
    ]);
    expect(textsIn(spec)!.map((item) => [item.text, item.x, item.y])).toEqual([
      ["Title", 400, 20],
      ["Title", 424, 44],
    ]);
    expect(imagesIn(spec)!.map((item) => [item.x, item.y])).toEqual([
      [700, 450],
      [724, 474],
    ]);
  });

  test("should put a text behind the window with the layer list", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({ layers: [...ONE_WINDOW.layers, { type: "text", text: "Title" }] });

    // Act
    await page.getByRole("button", { name: "Send Title backward" }).click();

    // Assert
    await expect.poll(async () => typesIn(await specInUrl())).toEqual(["text", "window"]);
  });

  test("should show a hint for the images that a link does not hold", async () => {
    // Arrange
    const spec = {
      layers: [...ONE_WINDOW.layers, { type: "image", x: 10, y: 10, width: 40, height: 20 }],
    };
    window.history.replaceState(null, "", `#spec=${await encodeSpec(spec)}`);

    // Act
    await mountApp();

    // Assert
    await expect
      .element(
        page.getByText(
          "The link does not hold 1 image. Double-click its placeholder to upload the file again.",
        ),
      )
      .toBeVisible();
  });

  test("should keep an uploaded image at its full size", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(ONE_WINDOW);
    const canvas = new OffscreenCanvas(1_000, 10);
    canvas.getContext("2d")!.fillRect(0, 0, 1_000, 10);
    const file = new File([await canvas.convertToBlob({ type: "image/png" })], "wide.png", {
      type: "image/png",
    });
    const clipboard = new DataTransfer();
    clipboard.items.add(file);

    // Act
    document.body.dispatchEvent(
      new ClipboardEvent("paste", { bubbles: true, clipboardData: clipboard }),
    );

    // Assert
    await expect
      .poll(() => {
        const src = imagesIn(window.tin.getSpec())?.[0]?.src;
        return src && imageSize(src)?.width;
      })
      .toBe(1_000);
  });

  test("should use an image URL as the background in the custom tab of the background panel", async () => {
    // Arrange
    const url = "https://example.com/photo.svg";
    stubImageServer(() => new Response(SVG, { headers: { "content-type": "image/svg+xml" } }));
    await mountApp();
    await window.tin.setSpec(ONE_WINDOW);
    await page.getByRole("button", { name: /^Background:/ }).click();
    const panel = page.getByRole("dialog", { name: "Background" });
    await panel.getByRole("button", { name: "Custom" }).click();

    // Act
    await userEvent.fill(panel.getByRole("textbox", { name: "Background image URL" }), url);
    await userEvent.keyboard("{Enter}");

    // Assert
    await expect.poll(() => window.tin.getSpec().background?.image).toBe(url);
    await expect.poll(() => document.querySelector(`image[href="${SVG_URL}"]`)).not.toBe(null);
  });
});

describe("layers", () => {
  const LAYERS: SpecInput = {
    width: 800,
    height: 600,
    layers: [
      {
        type: "window",
        x: 100,
        y: 100,
        panes: [
          {
            title: "a.ts",
            code: "const plans = 1;",
            annotations: [{ line: 1, match: "plans", code: "type Plans = number" }],
          },
        ],
      },
      { type: "text", text: "Title", x: 10, y: 10 },
    ],
  };

  test("should select a text and a window together and center them as a group", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(LAYERS);
    await page.getByRole("button", { name: "Text 1: Title" }).click();
    await page.getByRole("button", { name: "a.ts", exact: true }).click({ modifiers: ["Shift"] });

    // Act
    await page
      .getByRole("toolbar", { name: "2 layers" })
      .getByRole("button", { name: "Center horizontally in the image" })
      .click();

    // Assert
    await expect.poll(async () => textsIn(await specInUrl())?.[0]?.x).not.toBe(10);
    const spec = (await specInUrl())!;
    // The group moves as one, so the text and the window move the same distance
    expect(textsIn(spec)![0]!.x! - 10).toBe(windowsIn(spec)[0]!.x! - 100);
  });

  test("should give a text a solid color of the palette", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(LAYERS);
    await page.getByRole("button", { name: "Text 1: Title" }).click();
    await page
      .getByRole("toolbar", { name: "Tools of text 1" })
      .getByRole("button", { name: "Text color" })
      .click();

    // Act
    await page
      .getByRole("dialog", { name: "Text colors" })
      .getByRole("button", { name: "Blue", exact: true })
      .click();

    // Assert
    await expect.poll(async () => textsIn(await specInUrl())?.[0]?.color).toBe("#2563eb");
  });

  test("should show the popovers of a window below it in the layer list", async () => {
    // Act
    await mountApp();
    await window.tin.setSpec(LAYERS);

    // Assert
    await expect.poll(() => document.querySelectorAll(".layer-list > li").length).toBe(2);
    await expect.element(page.getByRole("button", { name: "Popover plans, line 1" })).toBeVisible();
  });

  test("should send a text behind a window from the menu of the text", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(LAYERS);
    await page.getByRole("button", { name: "Text 1: Title" }).click({ button: "right" });

    // Act
    await page.getByRole("menuitem", { name: /^Send to back/ }).click();

    // Assert
    await expect.poll(async () => typesIn(await specInUrl())).toEqual(["text", "window"]);
  });

  test("should bring a window in front of a text from the menu of the window", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(LAYERS);
    await expect.poll(() => document.querySelector(".window-hit")).not.toBe(null);
    const hit = document.querySelector<HTMLElement>(".window-hit")!;
    // A zoom after the new image scrolls the stage, and a scroll closes the menu
    await untilStill(hit);
    const { left, top } = hit.getBoundingClientRect();
    hit.dispatchEvent(
      new MouseEvent("contextmenu", { bubbles: true, clientX: left + 20, clientY: top + 20 }),
    );

    // Act
    await page.getByRole("menuitem", { name: /^Bring to front/ }).click();

    // Assert
    await expect.poll(async () => typesIn(await specInUrl())).toEqual(["text", "window"]);
  });

  test("should bring a window and an image in front of a text from the group menu", async () => {
    // Arrange
    const svg = btoa('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"/>');
    await mountApp();
    await window.tin.setSpec({
      ...LAYERS,
      layers: [
        ...LAYERS.layers,
        { type: "image", src: `data:image/svg+xml;base64,${svg}`, x: 400, y: 50 },
      ],
    });
    await expect.poll(() => document.querySelectorAll(".layer-row").length).toBe(2);
    const imageRow = [...document.querySelectorAll<HTMLElement>(".layer-row")].find(
      (row) => row.textContent === "Image 1",
    )!;
    imageRow.click();
    await page.getByRole("button", { name: "a.ts", exact: true }).click({ modifiers: ["Shift"] });
    await expect.element(page.getByRole("toolbar", { name: "2 layers" })).toBeVisible();
    const hit = document.querySelector<HTMLElement>(".window-hit")!;
    // A zoom after the new image scrolls the stage, and a scroll closes the menu
    await untilStill(hit);
    const { left, top } = hit.getBoundingClientRect();
    hit.dispatchEvent(
      new MouseEvent("contextmenu", { bubbles: true, clientX: left + 20, clientY: top + 20 }),
    );

    // Act
    await page.getByRole("menuitem", { name: /^Bring to front/ }).click();

    // Assert
    await expect.poll(async () => typesIn(await specInUrl())).toEqual(["text", "window", "image"]);
  });

  test("should select the windows, texts and images with the select all shortcut", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(LAYERS);
    await expect.poll(() => document.querySelector(".window-hit")).not.toBe(null);

    // Act
    await userEvent.keyboard("{ControlOrMeta>}a{/ControlOrMeta}");

    // Assert
    await expect.element(page.getByRole("toolbar", { name: "2 layers" })).toBeVisible();
  });

  test("should move the selection by 1 px with an arrow key and by 10 px with Shift", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(LAYERS);
    await page.getByRole("button", { name: "Text 1: Title" }).click();

    // Act
    await userEvent.keyboard("{ArrowRight}");
    await userEvent.keyboard("{Shift>}{ArrowDown}{/Shift}");

    // Assert
    await expect
      .poll(() => textsIn(window.tin.getSpec())?.map((text) => [text.x, text.y]))
      .toEqual([[11, 20]]);
    await expect.poll(() => document.querySelectorAll(".distance").length).toBe(4);
  });

  test("should move the selection with every arrow key after a click on a tool", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(LAYERS);
    await page.getByRole("button", { name: "Text 1: Title" }).click();
    await page.getByRole("button", { name: "Hand (H)" }).click();

    // Act
    await userEvent.keyboard("{ArrowRight}");
    await userEvent.keyboard("{ArrowRight}");
    await userEvent.keyboard("{ArrowRight}");

    // Assert
    await expect.poll(() => textsIn(window.tin.getSpec())?.[0]?.x).toBe(13);
  });

  const TWO_WINDOWS: SpecInput = {
    layers: [
      { type: "window", x: 0, y: 0, panes: [{ title: "a.ts", code: "const a = 1;" }] },
      { type: "window", x: 400, y: 0, panes: [{ title: "b.ts", code: "const b = 2;" }] },
    ],
  };

  test("should leave the code field with Escape and then move the window with an arrow key", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(TWO_WINDOWS);
    await codeField(1).click();

    // Act
    await userEvent.keyboard("{Escape}");
    await userEvent.keyboard("{ArrowRight}");

    // Assert
    await expect.poll(() => windowsIn(window.tin.getSpec())[0]?.x).toBe(1);
    expect(document.activeElement?.tagName).toBe("BODY");
    expect(windowsIn(window.tin.getSpec())[0]?.panes[0]?.code).toBe("const a = 1;");
  });

  test("should take the focus from the code of a window when another window is clicked", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(TWO_WINDOWS);
    await codeField(1).click();
    await expect.poll(() => document.querySelectorAll(".handle-header").length).toBe(2);
    const header = document.querySelectorAll<HTMLElement>(".handle-header")[1]!;

    // Act
    await page.elementLocator(header).click({ position: { x: 6, y: 6 } });
    await userEvent.keyboard("{ArrowRight}");

    // Assert
    await expect.poll(() => windowsIn(window.tin.getSpec())[1]?.x).toBe(401);
    expect(windowsIn(window.tin.getSpec())[0]?.panes[0]?.code).toBe("const a = 1;");
  });

  test("should keep the layer order when the order shortcut is pressed in the code field", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(TWO_WINDOWS);
    await codeField(1).click();

    // Act
    await userEvent.keyboard("{ControlOrMeta>}]{/ControlOrMeta}");

    // Assert
    const spec = window.tin.getSpec();
    expect(windowsIn(spec)[0]?.panes[0]?.title).toBe("a.ts");
  });

  test("should send a text that was just added to the back with the order shortcut", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(TWO_WINDOWS);
    await page.getByRole("button", { name: "Add text" }).click();
    await expect.poll(() => textsIn(window.tin.getSpec())?.length).toBe(1);
    await userEvent.keyboard("{Escape}");
    await expect.poll(() => document.activeElement?.tagName).toBe("BODY");

    // Act
    await userEvent.keyboard("{ControlOrMeta>}{Shift>}[[{/Shift}{/ControlOrMeta}");

    // Assert
    await expect.poll(() => typesIn(window.tin.getSpec())).toEqual(["text", "window", "window"]);
  });

  test("should keep the image in place while a resize makes it larger", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({
      layers: [{ type: "window", panes: [{ title: "a.ts", code: "const a = 1;" }] }],
    });
    await expect.poll(() => document.querySelectorAll(".resize-handle.corner").length).toBe(4);
    const canvas = document.querySelector<HTMLElement>(".canvas")!;
    const corner = document.querySelectorAll<HTMLElement>(".resize-handle.corner")[1]!;
    await untilStill(corner);
    const center = () => {
      const box = corner.getBoundingClientRect();
      return Math.round(box.left + box.width / 2);
    };
    const canvasLeft = Math.round(canvas.getBoundingClientRect().left);
    const start = center();
    const at = { clientX: start, clientY: 0, button: 0, pointerId: 1, bubbles: true };
    corner.dispatchEvent(new PointerEvent("pointerdown", at));
    const width = window.tin.getSpec().width;

    // Act
    corner.dispatchEvent(new PointerEvent("pointermove", { ...at, clientX: start + 150 }));

    // Assert
    await expect.poll(() => window.tin.getSpec().width).not.toBe(width);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(Math.round(canvas.getBoundingClientRect().left)).toBe(canvasLeft);
    expect(center()).toBe(start + 150);
    corner.dispatchEvent(new PointerEvent("pointerup", at));
  });

  test("should snap a moved layer to the top of a popover", async () => {
    // Arrange
    const svg = btoa('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="120"/>');
    await mountApp();
    await window.tin.setSpec({
      width: 900,
      height: 600,
      layers: [
        {
          type: "window",
          x: 40,
          y: 40,
          panes: [
            {
              code: "const a = 1;",
              annotations: [{ code: "const a: number", x: 300, y: 137 }],
            },
          ],
        },
        { type: "image", src: `data:image/svg+xml;base64,${svg}`, x: 700, y: 400 },
      ],
    });
    await expect.poll(() => document.querySelector(".handle-layer")).not.toBe(null);
    const element = document.querySelector<HTMLElement>(".handle-layer")!;
    const popover = document.querySelector<HTMLElement>(".handle-popover")!;
    await untilStill(element);
    const { left, top } = element.getBoundingClientRect();
    const at = { clientX: left + 5, clientY: top + 5, button: 0, pointerId: 1, bubbles: true };
    element.dispatchEvent(new PointerEvent("pointerdown", at));
    const target = popover.getBoundingClientRect().top + 3;

    // Act
    element.dispatchEvent(
      new PointerEvent("pointermove", { ...at, clientX: at.clientX - 20, clientY: target + 5 }),
    );

    // Assert
    await expect.poll(() => imagesIn(window.tin.getSpec())![0]!.y).not.toBe(400);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(
      Math.round(element.getBoundingClientRect().top - popover.getBoundingClientRect().top),
    ).toBe(0);
    expect(document.querySelectorAll(".guide.horizontal").length).toBe(1);
    element.dispatchEvent(new PointerEvent("pointerup", at));
  });

  test("should snap the resized edge of a window to an image layer", async () => {
    // Arrange
    const svg = btoa('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"/>');
    await mountApp();
    await window.tin.setSpec({
      width: 900,
      height: 600,
      layers: [
        { type: "window", x: 40, y: 40, width: 300, panes: [{ code: "const a = 1;" }] },
        { type: "image", src: `data:image/svg+xml;base64,${svg}`, x: 500, y: 450 },
      ],
    });
    await expect.poll(() => document.querySelector(".handle-layer")).not.toBe(null);
    const layer = document.querySelector<HTMLElement>(".handle-layer")!;
    await expect.poll(() => document.querySelectorAll(".resize-handle").length).toBe(8);
    // The handle at the right edge is the edge handle that is farthest to the right
    const right = [...document.querySelectorAll<HTMLElement>(".resize-handle:not(.corner)")].sort(
      (a, b) => b.getBoundingClientRect().left - a.getBoundingClientRect().left,
    )[0]!;
    await untilStill(right);
    const box = right.getBoundingClientRect();
    const at = {
      clientX: box.left + box.width / 2,
      clientY: box.top + box.height / 2,
      button: 0,
      pointerId: 1,
      bubbles: true,
    };
    right.dispatchEvent(new PointerEvent("pointerdown", at));
    const target = layer.getBoundingClientRect().left - 3;

    // Act
    right.dispatchEvent(new PointerEvent("pointermove", { ...at, clientX: target }));

    // Assert
    await expect.poll(() => windowsIn(window.tin.getSpec())[0]!.width).toBe(460);
    expect(document.querySelectorAll(".guide.vertical").length).toBe(1);
    right.dispatchEvent(new PointerEvent("pointerup", at));
  });

  test("should show the distances to the edges of the image while a layer moves", async () => {
    // Arrange
    const svg = btoa('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"/>');
    await mountApp();
    await window.tin.setSpec({
      ...LAYERS,
      layers: [
        ...LAYERS.layers,
        { type: "image", src: `data:image/svg+xml;base64,${svg}`, x: 100, y: 50 },
      ],
    });
    await expect.poll(() => document.querySelector(".handle-layer")).not.toBe(null);
    const element = document.querySelector<HTMLElement>(".handle-layer")!;
    await untilStill(element);
    const { left, top } = element.getBoundingClientRect();
    const at = { clientX: left + 5, clientY: top + 5, button: 0, pointerId: 1, bubbles: true };
    element.dispatchEvent(new PointerEvent("pointerdown", at));

    // Act
    element.dispatchEvent(
      new PointerEvent("pointermove", {
        ...at,
        clientX: at.clientX + 37,
        clientY: at.clientY + 23,
      }),
    );

    // Assert
    const side = (name: string) =>
      document.querySelector(`.distance[data-side="${name}"]`)?.textContent ?? null;
    await expect.poll(() => side("left")).not.toBe("100");
    await expect.poll(() => side("left")).not.toBe(null);
    const spec = window.tin.getSpec();
    const image = imagesIn(spec)![0]!;
    expect([side("left"), side("right"), side("top"), side("bottom")]).toEqual([
      `${image.x}`,
      `${spec.width! - image.x! - 40}`,
      `${image.y}`,
      `${spec.height! - image.y! - 20}`,
    ]);
    element.dispatchEvent(new PointerEvent("pointerup", at));
    await expect.poll(() => document.querySelectorAll(".distance").length).toBe(0);
  });
});

describe("presets", () => {
  const WINDOW: SpecInput["layers"][number] = { type: "window", panes: [{ code: "b" }] };
  const SPEC: SpecInput = {
    theme: "nord",
    background: { color: "#101010" },
    padding: 32,
    layers: [
      { type: "window", panes: [{ code: "a" }] },
      { type: "text", text: "@me" },
    ],
  };

  // Saves the image settings as a preset, with a change of the checkboxes of the dialog
  async function saveAsPreset(name: string, toggle: Array<string> = []) {
    await page.getByRole("button", { name: "Presets" }).click();
    await page.getByRole("button", { name: "Save as preset…" }).click();
    const dialog = page.getByRole("dialog", { name: "Save as preset" });
    await dialog.getByRole("textbox", { name: "Name" }).fill(name);
    for (const label of toggle) await dialog.getByRole("checkbox", { name: label }).click();
    await dialog.getByRole("button", { name: "Save preset" }).click();
    await expect.element(dialog).not.toBeInTheDocument();
  }

  // Applies a preset, with a change of the checkboxes of the apply dialog
  async function applyPreset(name: string, toggle: Array<string> = []) {
    await page.getByRole("button", { name: "Presets" }).click();
    await page.getByRole("button", { name: `Apply ${name}` }).click();
    const dialog = page.getByRole("dialog", { name: `Apply ${name}` });
    for (const label of toggle) await dialog.getByRole("checkbox", { name: label }).click();
    await dialog.getByRole("button", { name: "Apply", exact: true }).click();
    await expect.element(dialog).not.toBeInTheDocument();
  }

  test("should show the settings and the layers of a preset, all checked, before it applies", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(SPEC);
    await saveAsPreset("Brand", ["Text: @me"]);

    // Act
    await page.getByRole("button", { name: "Presets" }).click();
    await page.getByRole("button", { name: "Apply Brand" }).click();

    // Assert
    const dialog = page.getByRole("dialog", { name: "Apply Brand" });
    const boxes = dialog.getByRole("checkbox").all();
    expect(boxes.map((box) => box.element().getAttribute("aria-label"))).toEqual([
      "Theme",
      "Background",
      "Text: @me",
    ]);
    expect(boxes.map((box) => (box.element() as HTMLInputElement).checked)).toEqual([
      true,
      true,
      true,
    ]);
  });

  test("should apply only the checked settings and layers of a preset", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(SPEC);
    await saveAsPreset("Brand", ["Text: @me"]);
    await window.tin.setSpec({ layers: [WINDOW] });

    // Act
    await applyPreset("Brand", ["Background"]);

    // Assert
    await expect
      .poll(() => window.tin.getSpec())
      .toEqual({
        theme: "nord",
        layers: [WINDOW, { type: "text", text: "@me", "x-preset": "Brand" }],
      });
  });

  test("should keep the image when the apply dialog closes without an apply", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(SPEC);
    await saveAsPreset("Brand");
    await window.tin.setSpec({ layers: [WINDOW] });
    await page.getByRole("button", { name: "Presets" }).click();
    await page.getByRole("button", { name: "Apply Brand" }).click();

    // Act
    await page
      .getByRole("dialog", { name: "Apply Brand" })
      .getByRole("button", { name: "Cancel" })
      .click();

    // Assert
    await expect.element(page.getByRole("dialog", { name: "Apply Brand" })).not.toBeInTheDocument();
    expect(window.tin.getSpec()).toEqual({ layers: [WINDOW] });
  });

  test("should save the theme and the background as a preset and apply them to another image", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(SPEC);
    await saveAsPreset("Brand");
    await window.tin.setSpec({ layers: [WINDOW] });

    // Act
    await applyPreset("Brand");

    // Assert
    await expect
      .poll(() => window.tin.getSpec())
      .toEqual({ theme: "nord", background: { color: "#101010" }, layers: [WINDOW] });
  });

  test("should save only the checked groups", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(SPEC);
    await saveAsPreset("Spacing", ["Theme", "Background", "Spacing"]);
    await window.tin.setSpec({ layers: [WINDOW] });

    // Act
    await applyPreset("Spacing");

    // Assert
    await expect.poll(() => window.tin.getSpec()).toEqual({ padding: 32, layers: [WINDOW] });
  });

  test("should save the mode only when its checkbox is checked", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({ ...SPEC, mode: "light" });
    await saveAsPreset("Light", ["Theme", "Background", "Mode"]);
    await window.tin.setSpec({ theme: "vitesse", layers: [WINDOW] });

    // Act
    await applyPreset("Light");

    // Assert
    await expect
      .poll(() => window.tin.getSpec())
      .toEqual({ theme: "vitesse", mode: "light", layers: [WINDOW] });
  });

  test("should save a solid title bar as the window style", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({
      layers: [{ type: "window", titleBar: "solid", panes: [{ code: "a" }] }],
    });
    await saveAsPreset("Solid", ["Theme", "Window style"]);
    await window.tin.setSpec({ layers: [WINDOW] });

    // Act
    await applyPreset("Solid");

    // Assert
    await expect
      .poll(() => window.tin.getSpec())
      .toEqual({ layers: [{ ...WINDOW, titleBar: "solid" }] });
  });

  test("should save a background opacity without a background color", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({ background: { opacity: 0.5 }, layers: [WINDOW] });
    await saveAsPreset("Half", ["Theme"]);
    await window.tin.setSpec({ layers: [WINDOW] });

    // Act
    await applyPreset("Half");

    // Assert
    await expect
      .poll(() => window.tin.getSpec())
      .toEqual({ background: { opacity: 0.5 }, layers: [WINDOW] });
  });

  test("should save a checked window with its code", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(SPEC);
    await saveAsPreset("Window", ["Theme", "Background", "Window: Window 1"]);
    await window.tin.setSpec({ layers: [WINDOW] });

    // Act
    await applyPreset("Window");

    // Assert
    await expect
      .poll(() => window.tin.getSpec().layers)
      .toEqual([WINDOW, { type: "window", panes: [{ code: "a" }], "x-preset": "Window" }]);
  });

  test("should save an image without its file as a layer", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec({ layers: [WINDOW, { type: "image", width: 40, height: 40 }] });
    await saveAsPreset("Slot", ["Theme", "Image 1"]);
    await window.tin.setSpec({ layers: [WINDOW] });

    // Act
    await applyPreset("Slot");

    // Assert
    await expect
      .poll(() => window.tin.getSpec().layers)
      .toEqual([WINDOW, { type: "image", width: 40, height: 40, "x-preset": "Slot" }]);
  });

  test("should add a checked text of the preset only once when the preset applies again", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(SPEC);
    await saveAsPreset("Handle", ["Theme", "Background", "Text: @me"]);
    await window.tin.setSpec({ layers: [WINDOW] });
    await applyPreset("Handle");
    await expect.poll(() => textsIn(window.tin.getSpec()).length).toBe(1);

    // Act
    await applyPreset("Handle");

    // Assert
    await expect
      .poll(() => window.tin.getSpec().layers)
      .toEqual([WINDOW, { type: "text", text: "@me", "x-preset": "Handle" }]);
  });

  test("should undo the apply of a preset in one step", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(SPEC);
    await saveAsPreset("Brand");
    await window.tin.setSpec({ theme: "vitesse", layers: [WINDOW] });
    await applyPreset("Brand");
    await expect.poll(() => window.tin.getSpec().theme).toBe("nord");

    // Act
    await page.getByRole("button", { name: "Undo" }).click();

    // Assert
    await expect.poll(() => window.tin.getSpec()).toEqual({ theme: "vitesse", layers: [WINDOW] });
  });

  test("should start a new image with the default preset", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(SPEC);
    await saveAsPreset("Brand");
    await page.getByRole("button", { name: "Presets" }).click();
    await page.getByRole("button", { name: "Make Brand the default preset" }).click();
    window.history.replaceState(null, "", window.location.pathname);

    // Act
    await remountApp();

    // Assert
    await expect
      .poll(() => window.tin.getSpec())
      .toEqual({ ...DEFAULT_SPEC, theme: "nord", background: { color: "#101010" } });
  });

  test("should delete a preset", async () => {
    // Arrange
    await mountApp();
    await window.tin.setSpec(SPEC);
    await saveAsPreset("Brand");
    await page.getByRole("button", { name: "Presets" }).click();

    // Act
    await page.getByRole("button", { name: "Delete Brand" }).click();

    // Assert
    await expect.element(page.getByRole("button", { name: "Apply Brand" })).not.toBeInTheDocument();
  });

  test("should fill in the picture of a preset that a link does not hold", async () => {
    // Arrange
    const logo = `data:image/svg+xml;base64,${btoa('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"/>')}`;
    await mountApp();
    await window.tin.setSpec({ layers: [WINDOW, { type: "image", src: logo, width: 40 }] });
    await saveAsPreset("Brand", ["Image 1"]);
    const link = {
      layers: [WINDOW, { type: "image", width: 40, height: 20, "x-preset": "Brand" }],
    };
    window.history.replaceState(null, "", `#spec=${await encodeSpec(link)}`);

    // Act
    await remountApp();

    // Assert
    await expect
      .poll(() => imagesIn(window.tin.getSpec())?.map((image) => image.src))
      .toEqual([logo]);
  });

  test("should fill in the background picture of a preset that a link does not hold", async () => {
    // Arrange
    const picture = `data:image/svg+xml;base64,${btoa('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"/>')}`;
    await mountApp();
    await window.tin.setSpec({ background: { image: picture }, layers: [WINDOW] });
    await saveAsPreset("Brand");
    const link = { background: { "x-preset": "Brand" }, layers: [WINDOW] };
    window.history.replaceState(null, "", `#spec=${await encodeSpec(link)}`);

    // Act
    await remountApp();

    // Assert
    await expect.poll(() => window.tin.getSpec().background?.image).toBe(picture);
  });

  test("should scale a large picture down when a preset saves it", async () => {
    // Arrange
    const canvas = document.createElement("canvas");
    canvas.width = 4_000;
    canvas.height = 100;
    const photo = canvas.toDataURL("image/png");
    await mountApp();
    await window.tin.setSpec({ layers: [WINDOW, { type: "image", src: photo, width: 400 }] });

    // Act
    await saveAsPreset("Brand", ["Image 1"]);

    // Assert
    const [stored] = await listPresets();
    const image = stored!.preset.layers!.find((layer) => layer.type === "image");
    expect(imageSize(image!.src as string)).toEqual({ width: 2_048, height: 51 });
  });
});
