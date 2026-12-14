import * as sax from "sax";

export interface SvgOutlineElement {
  readonly name: string;
  readonly label: string;
  readonly start: number;
  end: number;
  readonly children: SvgOutlineElement[];
}

export class SvgOutlineParser {
  parse(text: string): SvgOutlineElement[] {
    const options = { position: true, strictEntities: true };
    const reader = sax.parser(true, options);
    const roots: SvgOutlineElement[] = [];
    const open: SvgOutlineElement[] = [];

    reader.onopentag = (tag) => {
      // Without namespace expansion sax returns the qualified name and string attributes.
      const id = tag.attributes.id;
      const element: SvgOutlineElement = {
        name: tag.name,
        label: typeof id === "string" && id.length > 0 ? `${tag.name}#${id}` : tag.name,
        // sax counts UTF-16 units consumed: startTagPosition is just after '<'.
        start: reader.startTagPosition - 1,
        end: reader.position,
        children: [],
      };
      const siblings = open.at(-1)?.children ?? roots;
      siblings.push(element);
      open.push(element);
    };
    reader.onclosetag = () => {
      const element = open.pop();
      if (element) element.end = reader.position;
    };
    reader.onerror = (error) => { throw error; };

    try {
      reader.write(text).close();
    } catch {
      // A user can stop typing anywhere in XML. Discard this version's partial tree.
      return [];
    }
    return roots.length === 1 ? roots : [];
  }
}
