import { z } from "zod";
import {
  attachmentSchema,
  httpUrlSchema,
} from "@gigwura/shared/schemas/common";
import type { ServiceDraft } from "@gigwura/shared/schemas/marketplace";
import { Download } from "./files";
export function SubmittedRequirements({
  title,
  questions,
  answers,
}: {
  title: string;
  questions: ServiceDraft["requirements"];
  answers: unknown;
}) {
  const saved = z
    .array(
      z.object({
        id: z.string(),
        value: z.string().default(""),
        file: attachmentSchema.optional(),
      }),
    )
    .catch([])
    .parse(answers);
  return (
    <section className="workroom-panel" aria-label={title}>
      <h2>{title}</h2>
      <dl>
        {questions.map((question) => {
          const answer = saved.find((item) => item.id === question.id);
          return (
            <div key={question.id}>
              <dt>{question.prompt}</dt>
              <dd>
                {answer?.value && <p>{answer.value}</p>}
                {answer?.file && <Download file={answer.file} />}
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}
export function DeliveryAttachments({
  files,
  links,
}: {
  files: unknown;
  links: unknown;
}) {
  return (
    <>
      {z
        .array(attachmentSchema)
        .catch([])
        .parse(files)
        .map((file) => (
          <Download key={file.path} file={file} />
        ))}
      {z
        .array(httpUrlSchema)
        .catch([])
        .parse(links ?? [])
        .map((link) => (
          <p key={link}>
            <a href={link} target="_blank" rel="noopener noreferrer">
              {link}
            </a>
          </p>
        ))}
    </>
  );
}
export function MilestoneChecklist({
  title,
  items,
}: {
  title: string;
  items: unknown;
}) {
  const checklist = z
    .array(z.object({ text: z.string(), done: z.boolean() }))
    .catch([])
    .parse(items);
  if (!checklist.length) return null;
  return (
    <fieldset disabled>
      <legend>{title}</legend>
      {checklist.map((item, index) => (
        <label key={index} className="workroom-row">
          <input type="checkbox" checked={item.done} readOnly />
          {item.text}
        </label>
      ))}
    </fieldset>
  );
}
