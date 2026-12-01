import {
  readFileSync,
  statSync,
} from "node:fs";
import {
  join,
} from "node:path";
import type {
  Readable,
} from "node:stream";
import ExcelJS from "exceljs";
import type {
  Prisma,
  PrismaClient,
} from "@prisma/client";
import {
  z,
} from "zod";

const FLOOR_PLAN_PATH = join(__dirname, "..", "data", "floor-plan.json");
const MAX_TEMPLATE_BYTES = 2 * 1024 * 1024;

export const BOOTH_TEMPLATE_COLUMNS = {
  company: "Firma",
  boothNumber: "Broj štanda",
  id: "ID",
} as const;

export type BoothTemplateRow = {
  row: number,
  company: string,
  boothNumber: string,
  id: string,
};

const cellText = (cell: ExcelJS.Cell) => (cell.text ?? "").trim();
const BOOTH_NUMBER_FORMAT = /^[A-Z0-9]{1,8}$/;

export const normalizeBoothNumber = (value: string): string | null => {
  const normalized = value.trim().toUpperCase().replace(/^0+(?=\d)/, "");

  return BOOTH_NUMBER_FORMAT.test(normalized) ? normalized : null;
};

export const ACCEPTED_PARTICIPANT_APPROVAL = {
  logoHidden: false,
  OR: [
    { booth: true },
    { panel: true },
    { cocktail: true },
    { talkParticipants: { gt: 0 } },
    { workshopParticipants: { gt: 0 } },
    { fusionParticipants: { gt: 0 } },
  ],
} satisfies Prisma.CompanyApplicationApprovalWhereInput;

export const acceptedApprovalSelect = {
  booth: true,
  panel: true,
  cocktail: true,
  talkParticipants: true,
  workshopParticipants: true,
  fusionParticipants: true,
  logoHidden: true,
} satisfies Prisma.CompanyApplicationApprovalSelect;

export const isAcceptedApproval = (
  approval: Prisma.CompanyApplicationApprovalGetPayload<{ select: typeof acceptedApprovalSelect, }> | null | undefined,
): boolean =>
  Boolean(
    approval
    && !approval.logoHidden
    && (
      approval.booth
      || approval.panel
      || approval.cocktail
      || 0 < approval.talkParticipants
      || 0 < approval.workshopParticipants
      || 0 < approval.fusionParticipants
    ),
  )
;

const num = z.number().finite();

const FloorPlanShape = z.discriminatedUnion("tag", [
  z.object({
    tag: z.literal("rect"),
    attrs: z.object({ x: num, y: num, width: num.positive(), height: num.positive() }).strict(),
  }).strict(),
  z.object({
    tag: z.literal("polygon"),
    attrs: z.object({ points: z.array(z.tuple([ num, num ])).min(3) }).strict(),
  }).strict(),
]);

const FloorPlanSchema = z.object({
  version: z.literal(1),
  source: z.string().optional(),
  viewBox: z.tuple([ num, num, num.positive(), num.positive() ]),
  booths: z.array(z.object({
    number: z.string().regex(BOOTH_NUMBER_FORMAT),
    shapes: z.array(FloorPlanShape).min(1),
  }).strict()),
}).strict().refine(
  (plan) => new Set(plan.booths.map((booth) => booth.number)).size === plan.booths.length,
  "Duplicate booth number",
);

export type FloorPlanFile = z.infer<typeof FloorPlanSchema>;

let cached: { mtimeMs: number, plan: FloorPlanFile | null, } | null = null;

export class FloorPlanService {
  public static parse(raw: unknown): FloorPlanFile {
    return FloorPlanSchema.parse(raw);
  }

  public static current(): FloorPlanFile | null {
    const stat = statSync(FLOOR_PLAN_PATH, { throwIfNoEntry: false });

    if (!stat) {
      cached = null;
      return null;
    }

    if (cached?.mtimeMs === stat.mtimeMs) {
      return cached.plan;
    }

    let plan: FloorPlanFile | null = null;
    try {
      plan = this.parse(JSON.parse(readFileSync(FLOOR_PLAN_PATH, "utf8")));
    } catch (e) {
      console.error(`[FloorPlanService] Invalid floor plan ${ FLOOR_PLAN_PATH }`, e);
    }

    cached = { mtimeMs: stat.mtimeMs, plan };

    return plan;
  }

  /**
   * floor-plan.json is a single file that is replaced every year, so it only describes the latest season.
   * Older seasons get no plan instead of being drawn on (and validated against) a layout they never had.
   */
  public static async forSeason(prisma: PrismaClient, seasonId: number): Promise<FloorPlanFile | null> {
    const latest = await prisma.season.findFirst({
      orderBy: {
        startsAt: "desc",
      },
      select: {
        id: true,
      },
    });

    return latest?.id === seasonId ? this.current() : null;
  }

  public static async readBoothTemplate(stream: Readable): Promise<BoothTemplateRow[]> {
    const chunks: Buffer[] = [];
    let size = 0;

    for await (const chunk of stream) {
      size += (chunk as Buffer).length;
      if (MAX_TEMPLATE_BYTES < size) {
        throw new Error("File is too large");
      }
      chunks.push(chunk as Buffer);
    }

    const workbook = new ExcelJS.Workbook();
    try {
      await workbook.xlsx.load(Buffer.concat(chunks));
    } catch {
      throw new Error("File is not a valid .xlsx");
    }

    const [ worksheet ] = workbook.worksheets;
    if (!worksheet) {
      throw new Error("File has no sheets");
    }

    const header = worksheet.getRow(1);
    const columnOf = (name: string) => {
      for (let i = 1; i <= header.cellCount; i++) {
        if (cellText(header.getCell(i)).toLowerCase() === name.toLowerCase()) {
          return i;
        }
      }
      return null;
    };

    const companyColumn = columnOf(BOOTH_TEMPLATE_COLUMNS.company);
    const boothColumn = columnOf(BOOTH_TEMPLATE_COLUMNS.boothNumber);
    const idColumn = columnOf(BOOTH_TEMPLATE_COLUMNS.id);

    if (!companyColumn || !boothColumn) {
      throw new Error(`Columns "${ BOOTH_TEMPLATE_COLUMNS.company }" and "${ BOOTH_TEMPLATE_COLUMNS.boothNumber }" are required`);
    }

    const rows: BoothTemplateRow[] = [];
    for (let i = 2; i <= worksheet.rowCount; i++) {
      const row = worksheet.getRow(i);
      const item = {
        row: i,
        company: cellText(row.getCell(companyColumn)),
        boothNumber: cellText(row.getCell(boothColumn)),
        id: idColumn ? cellText(row.getCell(idColumn)) : "",
      };

      if (item.company || item.boothNumber || item.id) {
        rows.push(item);
      }
    }

    return rows;
  }
}
