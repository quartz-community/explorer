import { resolveBasePath, simplifySlug } from "@quartz-community/utils/path";
import { describe, expect, it } from "vitest";
import { basePathFromBaseUrl, resolveExplorerBasePath } from "../src/components/scripts/basePath";

describe("basePathFromBaseUrl", () => {
  it("extracts the path segment from host, host:port, and HTTP(S) baseUrls (#17)", () => {
    expect(basePathFromBaseUrl("example.com/some-prefix")).toBe("/some-prefix");
    expect(basePathFromBaseUrl("example.com/some-prefix/")).toBe("/some-prefix");
    expect(basePathFromBaseUrl("example.com:8443/some-prefix")).toBe("/some-prefix");
    expect(basePathFromBaseUrl("example.com:8443/org/team/docs/")).toBe("/org/team/docs");
    expect(basePathFromBaseUrl("https://example.com/some-prefix")).toBe("/some-prefix");
    expect(basePathFromBaseUrl("http://localhost:8080/some-prefix/")).toBe("/some-prefix");
    expect(basePathFromBaseUrl("//example.com/some-prefix")).toBe("/some-prefix");
    expect(basePathFromBaseUrl("[::1]:8080/some-prefix")).toBe("/some-prefix");
    expect(basePathFromBaseUrl("example.com/my docs")).toBe("/my%20docs");
  });

  it("returns empty string for root domains, missing values, non-HTTP(S) schemes, or invalid URLs", () => {
    expect(basePathFromBaseUrl(undefined)).toBe("");
    expect(basePathFromBaseUrl("")).toBe("");
    expect(basePathFromBaseUrl("example.com")).toBe("");
    expect(basePathFromBaseUrl("example.com/")).toBe("");
    expect(basePathFromBaseUrl("example.com:8443")).toBe("");
    expect(basePathFromBaseUrl("file:///etc/passwd")).toBe("");
    expect(basePathFromBaseUrl("javascript://example.com/a")).toBe("");
    expect(basePathFromBaseUrl("mailto:user@example.com/prefix")).toBe("");
    expect(basePathFromBaseUrl("https:///etc/passwd")).toBe("");
    expect(basePathFromBaseUrl("///etc/passwd")).toBe("");
    expect(basePathFromBaseUrl("/some-prefix")).toBe("");
    expect(basePathFromBaseUrl("http://[invalid")).toBe("");
  });
});

describe("resolveExplorerBasePath", () => {
  it("prefers an explicit body data-basepath when set", () => {
    expect(
      resolveExplorerBasePath({
        bodyBasePath: "/Obsidian-TTRPG-Quartz",
        configBasePath: "/other",
        pathname: "/",
        currentSlug: "index",
      }),
    ).toBe("/Obsidian-TTRPG-Quartz");
    expect(
      resolveExplorerBasePath({
        bodyBasePath: "/some-prefix/",
        pathname: "/some-prefix/",
        currentSlug: "index",
      }),
    ).toBe("/some-prefix");
  });

  it("resolves Explorer links under a reverse-proxy-stripped subpath when body data-basepath is empty (#17)", () => {
    for (const baseUrl of ["example.com:8443/some-prefix", "example.com/some-prefix"]) {
      const configBasePath = basePathFromBaseUrl(baseUrl);

      const onHome = resolveExplorerBasePath({
        bodyBasePath: "",
        configBasePath,
        pathname: "/some-prefix/",
        currentSlug: "index",
      });
      expect(onHome).toBe("/some-prefix");
      expect(resolveBasePath(simplifySlug("00-some-folder/index"), onHome)).toBe(
        "/some-prefix/00-some-folder/",
      );
      expect(resolveBasePath("00-some-folder/page", onHome)).toBe(
        "/some-prefix/00-some-folder/page",
      );

      expect(
        resolveExplorerBasePath({
          bodyBasePath: undefined,
          configBasePath,
          pathname: "/some-prefix/00-some-folder/page",
          currentSlug: "00-some-folder/page",
        }),
      ).toBe("/some-prefix");

      expect(
        resolveExplorerBasePath({
          bodyBasePath: "",
          configBasePath,
          pathname: "/some-prefix/00-some-folder/",
          currentSlug: "00-some-folder/index",
        }),
      ).toBe("/some-prefix");

      expect(
        resolveExplorerBasePath({
          bodyBasePath: "",
          configBasePath,
          pathname: "/some-prefix/missing",
          currentSlug: "404",
        }),
      ).toBe("/some-prefix");
    }
  });

  it("keeps root links in local --serve mode even when baseUrl has a subpath", () => {
    const configBasePath = basePathFromBaseUrl("user.github.io/my-wiki");

    expect(
      resolveExplorerBasePath({
        bodyBasePath: "",
        configBasePath,
        pathname: "/",
        currentSlug: "index",
      }),
    ).toBe("");
    expect(
      resolveExplorerBasePath({
        bodyBasePath: "",
        configBasePath,
        pathname: "/00-some-folder/page",
        currentSlug: "00-some-folder/page",
      }),
    ).toBe("");
    // A folder sharing baseUrl's subpath name stays at root on localhost:8080, while
    // `/my-wiki/my-wiki/page` under the subpath still resolves to `/my-wiki`.
    expect(
      resolveExplorerBasePath({
        bodyBasePath: "",
        configBasePath,
        pathname: "/my-wiki/page",
        currentSlug: "my-wiki/page",
      }),
    ).toBe("");
    expect(
      resolveExplorerBasePath({
        bodyBasePath: "",
        configBasePath,
        pathname: "/my-wiki/",
        currentSlug: "my-wiki/index",
      }),
    ).toBe("");
    expect(
      resolveExplorerBasePath({
        bodyBasePath: "",
        configBasePath,
        pathname: "/my-wiki/my-wiki/page",
        currentSlug: "my-wiki/page",
      }),
    ).toBe("/my-wiki");
    expect(
      resolveExplorerBasePath({
        bodyBasePath: "",
        configBasePath,
        pathname: "/missing",
        currentSlug: "404",
      }),
    ).toBe("");
  });

  it("handles folder slug index/, segment boundaries, and canonical encoding without reflecting arbitrary paths", () => {
    // Simplified folder slug "index/" at root vs beneath a subpath
    expect(
      resolveExplorerBasePath({
        bodyBasePath: "",
        configBasePath: "/index",
        pathname: "/index/index.html",
        currentSlug: "index/",
      }),
    ).toBe("");
    expect(
      resolveExplorerBasePath({
        bodyBasePath: "",
        configBasePath: "/some-prefix",
        pathname: "/some-prefix/index/index.html",
        currentSlug: "index/",
      }),
    ).toBe("/some-prefix");

    // Prefix boundary: "/some-prefix-extra" must not match "/some-prefix"
    expect(
      resolveExplorerBasePath({
        bodyBasePath: "",
        configBasePath: "/some-prefix",
        pathname: "/some-prefix-extra/page",
        currentSlug: "page",
      }),
    ).toBe("");

    // Unrelated or root-configured paths never reflect pathname into Explorer links
    expect(
      resolveExplorerBasePath({
        bodyBasePath: "",
        configBasePath: "/docs",
        pathname: "/other-app/",
        currentSlug: "index",
      }),
    ).toBe("");
    expect(
      resolveExplorerBasePath({
        bodyBasePath: "",
        configBasePath: basePathFromBaseUrl("example.com"),
        pathname: "/other-app/",
        currentSlug: "index",
      }),
    ).toBe("");

    // Alternate encoding / Unicode normalization returns canonical configBasePath
    expect(
      resolveExplorerBasePath({
        bodyBasePath: "",
        configBasePath: "/docs",
        pathname: "/%64%6f%63%73/page",
        currentSlug: "page",
      }),
    ).toBe("/docs");
    expect(
      resolveExplorerBasePath({
        bodyBasePath: "",
        configBasePath: "/caf%C3%A9",
        pathname: "/cafe\u0301/page",
        currentSlug: "page",
      }),
    ).toBe("/caf%C3%A9");
    expect(
      resolveExplorerBasePath({
        bodyBasePath: "",
        configBasePath: basePathFromBaseUrl("example.com/100% docs"),
        pathname: "/100%25%20docs/page",
        currentSlug: "page",
      }),
    ).toBe("/100%%20docs");
  });
});
