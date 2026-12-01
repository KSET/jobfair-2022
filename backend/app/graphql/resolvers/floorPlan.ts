import {
  Arg,
  Authorized,
  Ctx,
  Field,
  Float,
  Int,
  Mutation,
  ObjectType,
  Query,
  Resolver,
} from "type-graphql";
import {
  Prisma,
} from "@prisma/client";
import {
  type FileUpload,
  GraphQLUpload,
} from "graphql-upload";
import {
  type Context,
} from "../../types/apollo-context";
import {
  Role,
} from "../../helpers/auth";
import {
  FieldError,
} from "../helpers/validation";
import {
  EventsService,
} from "../../services/events-service";
import {
  ACCEPTED_PARTICIPANT_APPROVAL,
  acceptedApprovalSelect,
  type FloorPlanFile,
  FloorPlanService,
  isAcceptedApproval,
  normalizeBoothNumber,
} from "../../services/floor-plan-service";

@ObjectType()
class FloorPlanShapeAttrs {
  @Field(() => Float, { nullable: true })
    x: number | null = null;

  @Field(() => Float, { nullable: true })
    y: number | null = null;

  @Field(() => Float, { nullable: true })
    width: number | null = null;

  @Field(() => Float, { nullable: true })
    height: number | null = null;

  @Field(() => [ [ Float ] ], { nullable: true })
    points: [ number, number ][] | null = null;
}

@ObjectType()
class FloorPlanShape {
  @Field()
    tag: string = "";

  @Field(() => FloorPlanShapeAttrs)
    attrs: FloorPlanShapeAttrs = new FloorPlanShapeAttrs();
}

@ObjectType()
class FloorPlanCompany {
  @Field()
    uid: string = "";

  @Field()
    brandName: string = "";

  @Field(() => String, { nullable: true })
    logoUrl: string | null = null;
}

@ObjectType()
class FloorPlanBooth {
  @Field()
    number: string = "";

  @Field(() => [ FloorPlanShape ])
    shapes: FloorPlanShape[] = [];

  @Field(() => FloorPlanCompany, { nullable: true })
    company: FloorPlanCompany | null = null;
}

@ObjectType()
class FloorPlan {
  @Field(() => [ Float ])
    viewBox: number[] = [];

  @Field(() => [ FloorPlanBooth ])
    booths: FloorPlanBooth[] = [];
}

@ObjectType()
class AdminFloorPlanApplication {
  @Field()
    companyUid: string = "";

  @Field()
    brandName: string = "";

  @Field(() => String, { nullable: true })
    boothNumber: string | null = null;

  @Field()
    accepted: boolean = false;

  @Field()
    boothApproved: boolean = false;

  @Field(() => String, { nullable: true })
    logoUrl: string | null = null;
}

@ObjectType()
class AdminFloorPlan {
  @Field(() => FloorPlan, { nullable: true })
    plan: FloorPlan | null = null;

  @Field(() => [ AdminFloorPlanApplication ])
    applications: AdminFloorPlanApplication[] = [];
}

@ObjectType()
class SetCompanyApplicationBoothNumberResponse {
  @Field(() => [ FieldError ], { nullable: true })
    errors?: FieldError[];

  @Field(() => String, { nullable: true })
    boothNumber?: string | null;
}

@ObjectType()
class ImportBoothNumbersResponse {
  @Field(() => Int)
    updated: number = 0;

  @Field(() => [ String ])
    errors: string[] = [];

  @Field(() => [ String ])
    warnings: string[] = [];

  @Field(() => [ AdminFloorPlanApplication ], { nullable: true })
    applications: AdminFloorPlanApplication[] | null = null;
}

const logoUrlFor = (ctx: Context, imageUid: string | null | undefined) => {
  if (!imageUid) {
    return null;
  }

  const base = process.env.BASE_URL || `${ ctx.req.get("host") || "" }/api`;

  return `${ base }/i/${ imageUid }/thumb`;
};

const toGraphQLPlan = (
  plan: FloorPlanFile,
  companies: Map<string, FloorPlanCompany>,
): FloorPlan => ({
  viewBox: plan.viewBox,
  booths: plan.booths.map((booth) => ({
    number: booth.number,
    company: companies.get(booth.number) ?? null,
    shapes: booth.shapes.map((shape) => ({
      tag: shape.tag,
      attrs:
        "rect" === shape.tag
          ? { ...shape.attrs, points: null }
          : { x: null, y: null, width: null, height: null, points: shape.attrs.points },
    })),
  })),
});

const companySelect = {
  uid: true,
  brandName: true,
  rasterLogo: {
    select: {
      uid: true,
    },
  },
} satisfies Prisma.CompanySelect;

@Resolver(() => FloorPlan)
export class FloorPlanQueryResolver {
  @Query(() => FloorPlan, { nullable: true })
  async floorPlan(
    @Ctx() ctx: Context,
  ): Promise<FloorPlan | null> {
    const now = new Date();

    const season = await ctx.prisma.season.findFirst({
      where: {
        startsAt: { lte: now },
        endsAt: { gte: now },
        showParticipantsFrom: { lte: now },
        showParticipantsUntil: { gte: now },
      },
      select: {
        id: true,
        uid: true,
      },
    });

    if (!season) {
      return null;
    }

    const plan = await FloorPlanService.forSeason(ctx.prisma, season.id);

    if (!plan) {
      return null;
    }

    const applications = await ctx.prisma.companyApplication.findMany({
      where: {
        forSeasonId: season.id,
        boothNumber: {
          in: plan.booths.map((booth) => booth.number),
        },
        approval: ACCEPTED_PARTICIPANT_APPROVAL,
      },
      select: {
        boothNumber: true,
        forCompany: {
          select: companySelect,
        },
      },
    });

    const companies = new Map<string, FloorPlanCompany>();
    for (const { boothNumber, forCompany } of applications) {
      companies.set(boothNumber!, {
        uid: forCompany.uid,
        brandName: forCompany.brandName,
        logoUrl: logoUrlFor(ctx, forCompany.rasterLogo?.uid),
      });
    }

    return toGraphQLPlan(plan, companies);
  }
}

@Resolver(() => AdminFloorPlan)
export class FloorPlanAdminResolver {
  @Query(() => AdminFloorPlan, { nullable: true })
  @Authorized(Role.Admin)
  async adminFloorPlan(
    @Ctx() ctx: Context,
      @Arg("season") seasonUid: string,
  ): Promise<AdminFloorPlan | null> {
    const season = await ctx.prisma.season.findUnique({
      where: {
        uid: seasonUid,
      },
      select: {
        id: true,
        uid: true,
      },
    });

    if (!season) {
      return null;
    }

    const applications = await ctx.prisma.companyApplication.findMany({
      where: {
        forSeasonId: season.id,
      },
      select: {
        boothNumber: true,
        approval: {
          select: acceptedApprovalSelect,
        },
        forCompany: {
          select: companySelect,
        },
      },
      orderBy: {
        forCompany: {
          brandName: "asc",
        },
      },
    });

    const plan = await FloorPlanService.forSeason(ctx.prisma, season.id);
    const companies = new Map<string, FloorPlanCompany>();
    for (const { boothNumber, forCompany } of applications) {
      if (boothNumber) {
        companies.set(boothNumber, {
          uid: forCompany.uid,
          brandName: forCompany.brandName,
          logoUrl: logoUrlFor(ctx, forCompany.rasterLogo?.uid),
        });
      }
    }

    return {
      plan: plan ? toGraphQLPlan(plan, companies) : null,
      applications: applications.map(({ boothNumber, approval, forCompany }) => ({
        companyUid: forCompany.uid,
        brandName: forCompany.brandName,
        boothNumber,
        accepted: isAcceptedApproval(approval),
        boothApproved: Boolean(approval?.booth),
        logoUrl: logoUrlFor(ctx, forCompany.rasterLogo?.uid),
      })),
    };
  }

  @Mutation(() => SetCompanyApplicationBoothNumberResponse)
  @Authorized(Role.Admin)
  async setCompanyApplicationBoothNumber(
    @Ctx() ctx: Context,
      @Arg("season") seasonUid: string,
      @Arg("company") companyUid: string,
      @Arg("boothNumber", () => String, { nullable: true }) rawBoothNumber: string | null,
  ): Promise<SetCompanyApplicationBoothNumberResponse> {
    const error = (message: string) => ({
      errors: [
        {
          field: "boothNumber",
          message,
        },
      ],
    });

    const application = await ctx.prisma.companyApplication.findFirst({
      where: {
        forSeason: {
          uid: seasonUid,
        },
        forCompany: {
          uid: companyUid,
        },
      },
      select: {
        id: true,
        forSeasonId: true,
        boothNumber: true,
        approval: {
          select: acceptedApprovalSelect,
        },
      },
    });

    if (!application) {
      return error("Application not found");
    }

    const isClearing = null === rawBoothNumber || "" === rawBoothNumber.trim();
    const boothNumber = isClearing ? null : normalizeBoothNumber(rawBoothNumber);

    if (!isClearing && !boothNumber) {
      return error("Invalid booth number");
    }

    if (boothNumber === application.boothNumber) {
      return {
        boothNumber,
      };
    }

    if (boothNumber && !isAcceptedApproval(application.approval)) {
      return error("Company is not accepted");
    }

    const takenMessage = async () => {
      const holder = await ctx.prisma.companyApplication.findFirst({
        where: {
          forSeasonId: application.forSeasonId,
          boothNumber,
          NOT: {
            id: application.id,
          },
        },
        select: {
          forCompany: {
            select: {
              brandName: true,
            },
          },
        },
      });

      return holder ? `Booth ${ boothNumber! } is taken by ${ holder.forCompany.brandName }` : null;
    };

    if (boothNumber) {
      const taken = await takenMessage();
      if (taken) {
        return error(taken);
      }
    }

    try {
      await ctx.prisma.companyApplication.update({
        where: {
          id: application.id,
        },
        data: {
          boothNumber,
        },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && "P2002" === e.code) {
        return error(await takenMessage() ?? `Booth ${ boothNumber! } is taken`);
      }

      throw e;
    }

    void EventsService.logEvent(
      "company-application:booth-number:set",
      ctx.user!.id,
      {
        season: seasonUid,
        company: companyUid,
        from: application.boothNumber,
        to: boothNumber,
      },
    );

    return {
      boothNumber,
    };
  }

  @Mutation(() => ImportBoothNumbersResponse)
  @Authorized(Role.Admin)
  async importBoothNumbers(
    @Ctx() ctx: Context,
      @Arg("season") seasonUid: string,
      @Arg("file", () => GraphQLUpload) file: FileUpload,
  ): Promise<ImportBoothNumbersResponse> {
    const result = new ImportBoothNumbersResponse();

    const season = await ctx.prisma.season.findUnique({
      where: {
        uid: seasonUid,
      },
      select: {
        id: true,
        uid: true,
      },
    });

    if (!season) {
      result.errors.push("Season not found");
      return result;
    }

    let rows;
    try {
      rows = await FloorPlanService.readBoothTemplate((await file).createReadStream());
    } catch (e) {
      result.errors.push((e as Error).message);
      return result;
    }

    const applications = await ctx.prisma.companyApplication.findMany({
      where: {
        forSeasonId: season.id,
      },
      select: {
        id: true,
        boothNumber: true,
        approval: {
          select: acceptedApprovalSelect,
        },
        forCompany: {
          select: companySelect,
        },
      },
      orderBy: {
        forCompany: {
          brandName: "asc",
        },
      },
    });
    type Application = (typeof applications)[number];

    const byUid = new Map(applications.map((a) => [ a.forCompany.uid, a ]));
    const byName = new Map<string, Application[]>();
    for (const application of applications) {
      const name = application.forCompany.brandName.trim().toLowerCase();
      byName.set(name, [ ...(byName.get(name) ?? []), application ]);
    }

    const changes = new Map<number, { boothNumber: string, row: number, application: Application, }>();

    for (const row of rows) {
      if (!row.boothNumber) {
        continue;
      }

      const boothNumber = normalizeBoothNumber(row.boothNumber);
      if (!boothNumber) {
        result.errors.push(`Row ${ row.row }: invalid booth number "${ row.boothNumber }"`);
        continue;
      }

      const named = byName.get(row.company.toLowerCase()) ?? [];
      const application = byUid.get(row.id) ?? (1 === named.length ? named[0] : undefined);
      if (!application) {
        result.errors.push(
          1 < named.length
            ? `Row ${ row.row }: more than one company is called "${ row.company }"`
            : `Row ${ row.row }: company "${ row.company }" has no application this season`,
        );
        continue;
      }

      if (!isAcceptedApproval(application.approval)) {
        result.errors.push(`Row ${ row.row }: ${ application.forCompany.brandName } is not accepted`);
        continue;
      }

      const previous = changes.get(application.id);
      if (previous && previous.boothNumber !== boothNumber) {
        result.errors.push(`Row ${ row.row }: ${ application.forCompany.brandName } is already in row ${ previous.row }`);
        continue;
      }

      changes.set(application.id, { boothNumber, row: row.row, application });
    }

    const holders = new Map<string, string>();
    for (const application of applications) {
      const boothNumber = changes.get(application.id)?.boothNumber ?? application.boothNumber;
      if (!boothNumber) {
        continue;
      }

      const holder = holders.get(boothNumber);
      if (holder) {
        result.errors.push(`Booth ${ boothNumber } would be given to both ${ holder } and ${ application.forCompany.brandName }`);
      }
      holders.set(boothNumber, application.forCompany.brandName);
    }

    if (0 < result.errors.length) {
      return result;
    }

    const plan = await FloorPlanService.forSeason(ctx.prisma, season.id);
    const planNumbers = new Set(plan?.booths.map((booth) => booth.number) ?? []);
    const toUpdate = [ ...changes.entries() ].filter(([ , change ]) => change.application.boothNumber !== change.boothNumber);

    for (const [ , change ] of toUpdate) {
      if (plan && !planNumbers.has(change.boothNumber)) {
        result.warnings.push(`Row ${ change.row }: booth ${ change.boothNumber } is not on the floor plan`);
      }
    }

    try {
      await ctx.prisma.$transaction([
        ctx.prisma.companyApplication.updateMany({
          where: {
            id: {
              in: toUpdate.map(([ id ]) => id),
            },
          },
          data: {
            boothNumber: null,
          },
        }),
        ...toUpdate.map(([ id, change ]) => ctx.prisma.companyApplication.update({
          where: {
            id,
          },
          data: {
            boothNumber: change.boothNumber,
          },
        })),
      ]);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && "P2002" === e.code) {
        result.errors.push("A booth number in the file was taken by someone else in the meantime. Reload the page and import again.");
        return result;
      }

      throw e;
    }

    result.updated = toUpdate.length;
    result.applications = applications.map((application) => ({
      companyUid: application.forCompany.uid,
      brandName: application.forCompany.brandName,
      boothNumber: changes.get(application.id)?.boothNumber ?? application.boothNumber,
      accepted: isAcceptedApproval(application.approval),
      boothApproved: Boolean(application.approval?.booth),
      logoUrl: logoUrlFor(ctx, application.forCompany.rasterLogo?.uid),
    }));

    void EventsService.logEvent(
      "company-application:booth-number:import",
      ctx.user!.id,
      {
        season: seasonUid,
        changes: toUpdate.map(([ , change ]) => ({
          company: change.application.forCompany.uid,
          from: change.application.boothNumber,
          to: change.boothNumber,
        })),
      },
    );

    return result;
  }
}
