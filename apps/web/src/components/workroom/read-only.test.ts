import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import {
  SubmittedRequirements,
  DeliveryAttachments,
  MilestoneChecklist,
} from "./read-only";
vi.mock("./files", () => ({
  Download: ({ file }: { file: { name: string } }) =>
    createElement("button", { type: "button" }, file.name),
}));
const file = {
  name: "Source records.pdf",
  path: "contracts/private-owner/source.pdf",
  mime: "application/pdf",
  size: 100,
};
it("renders submitted text/choice answers beside their questions and keeps file references behind Download", () => {
  const html = renderToStaticMarkup(
    createElement(SubmittedRequirements, {
      title: "Project details",
      questions: [
        {
          id: "text",
          prompt: "What is the business name?",
          type: "text",
          required: true,
        },
        {
          id: "choice",
          prompt: "Which reporting period?",
          type: "choice",
          required: true,
          options: ["October", "November"],
        },
        {
          id: "file",
          prompt: "Share your records",
          type: "file",
          required: true,
        },
      ],
      answers: [
        { id: "text", value: "Akosua's shop" },
        { id: "choice", value: "October" },
        { id: "file", value: "", file },
      ],
    }),
  );
  expect(html).toContain("What is the business name?");
  expect(html).toContain("Akosua&#x27;s shop");
  expect(html).toContain("Which reporting period?");
  expect(html).toContain("October");
  expect(html).toContain('<button type="button">Source records.pdf</button>');
  expect(html).not.toContain(file.path);
  expect(html).not.toContain("textarea");
  expect(html).not.toContain("<select");
});
it("renders historical files and safe links with the same private download control", () => {
  const html = renderToStaticMarkup(
    createElement(DeliveryAttachments, {
      files: [file],
      links: ["https://example.test/first-draft"],
    }),
  );
  expect(html).toContain("Source records.pdf");
  expect(html).not.toContain(file.path);
  expect(html).toContain('href="https://example.test/first-draft"');
  expect(html).toContain('rel="noopener noreferrer"');
});
it("shows persisted checked and unchecked retainer deliverables without editable controls", () => {
  const html = renderToStaticMarkup(
    createElement(MilestoneChecklist, {
      title: "Deliverables",
      items: [
        { text: "Reconcile accounts", done: true },
        { text: "Prepare report", done: false },
      ],
    }),
  );
  expect(html).toContain('<fieldset disabled="">');
  expect(html).toContain("Reconcile accounts");
  expect(html).toContain("Prepare report");
  expect(html.match(/checked=""/g)).toHaveLength(1);
});
