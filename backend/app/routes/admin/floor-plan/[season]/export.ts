import ExcelJS from "exceljs";
import contentDisposition from "content-disposition";
import {
  AuthRouter,
} from "../../../../helpers/route";
import {
  Role,
} from "../../../../helpers/auth";
import {
  type Dict,
} from "../../../../types/helpers";
import {
  prisma,
} from "../../../../providers/prisma";
import {
  ACCEPTED_PARTICIPANT_APPROVAL,
  BOOTH_TEMPLATE_COLUMNS,
} from "../../../../services/floor-plan-service";

const router = new AuthRouter({
  role: Role.Admin,
});

router.getRaw("/booths.xlsx", async (req, res) => {
  const { season } = req.params as Dict<string>;

  const applications = await prisma.companyApplication.findMany({
    where: {
      forSeason: {
        uid: season,
      },
      approval: ACCEPTED_PARTICIPANT_APPROVAL,
    },
    select: {
      boothNumber: true,
      forCompany: {
        select: {
          uid: true,
          brandName: true,
        },
      },
    },
    orderBy: {
      forCompany: {
        brandName: "asc",
      },
    },
  });

  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("Štandovi");

  worksheet.columns = [
    { header: BOOTH_TEMPLATE_COLUMNS.company, key: "company", width: 40 },
    { header: BOOTH_TEMPLATE_COLUMNS.boothNumber, key: "boothNumber", width: 15 },
    { header: BOOTH_TEMPLATE_COLUMNS.id, key: "id", hidden: true },
  ];
  worksheet.getRow(1).font = { bold: true };

  // Prefilled with the current numbers; on import a blank cell leaves the booth unchanged
  for (const { boothNumber, forCompany } of applications) {
    worksheet.addRow({
      company: forCompany.brandName,
      boothNumber: boothNumber ?? "",
      id: forCompany.uid,
    });
  }

  res
    .header("content-type", "application/vnd.ms-excel")
    .header("cache-control", "no-cache")
    .header("pragma", "no-store, private, no-cache, max-age=0, must-revalidate")
    .header("expires", "-1")
    .header("content-disposition", contentDisposition("standovi.xlsx"))
  ;

  try {
    await workbook.xlsx.write(res);
  } catch {
  }

  return res.end();
});

export default router;
