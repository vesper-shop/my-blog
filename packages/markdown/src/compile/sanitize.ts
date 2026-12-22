import { defaultSchema } from "rehype-sanitize";

const sanitizerTags = defaultSchema.tagNames;
if (!sanitizerTags) throw new Error("Sanitizer tag names are missing");
const sanitizerAttributes = defaultSchema.attributes;
if (!sanitizerAttributes) throw new Error("Sanitizer attributes are missing");
const sanitizerDivAttributes = sanitizerAttributes.div;
if (!sanitizerDivAttributes) throw new Error("Sanitizer div attributes are missing");
export const sanitizeSchema = {
  ...defaultSchema,
  // IDs come from the heading compiler and remark's prefixed footnotes, not source HTML.
  clobberPrefix: "",
  tagNames: [...sanitizerTags, "mark"],
  attributes: {
    ...defaultSchema.attributes,
    details: ["open"],
    div: [...sanitizerDivAttributes, ["className", /^(?:math|katex)/u]],
    span: [["className", /^(?:math|katex)/u], "ariaHidden"],
    mark: [["className", /^flexible-marker/u]],
  },
};
