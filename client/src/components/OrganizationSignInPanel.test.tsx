import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { OrganizationSignInPanel, organizationSignInHighlights } from "./OrganizationSignInPanel";

describe("OrganizationSignInPanel", () => {
  it("describes the organization access model without revealing organization data", () => {
    const markup = renderToStaticMarkup(<OrganizationSignInPanel />);
    expect(organizationSignInHighlights).toHaveLength(3);
    expect(markup).toContain("Sign in to your organization workspace.");
    expect(markup).toContain("Organization member access");
    expect(markup).toContain("Continue securely");
    expect(markup).not.toContain("rtsp://");
  });
});
