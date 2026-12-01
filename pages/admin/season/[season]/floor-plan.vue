<template>
  <app-max-width-container>
    <div>
      <nuxt-link :to="{ name: 'admin' }">
        &larr;
        <translated-text trans-key="admin.floor-plan.back" />
      </nuxt-link>
    </div>

    <h1>
      <translated-text trans-key="admin.floor-plan.title" />
      <template v-if="seasonName">
        &mdash; {{ seasonName }}
      </template>
    </h1>

    <div :class="$style.toolbar">
      <span>
        <template v-if="plan">
          <translated-text trans-key="admin.floor-plan.booths" />:
          <strong>{{ assignedCount }} / {{ plan.booths.length }}</strong>
        </template>
        <em v-else>
          <translated-text trans-key="admin.floor-plan.no-plan" />
        </em>
      </span>

      <div :class="$style.actions">
        <a
          :href="exportUrl"
          class="p-button p-button-outlined"
        >
          <i class="pi pi-download p-button-icon p-button-icon-left" />
          <span class="p-button-label">
            <translated-text trans-key="admin.floor-plan.export-template" />
          </span>
        </a>
        <p-button
          :loading="isImporting"
          class="p-button-secondary"
          type="button"
          @click="fileInput?.click()"
        >
          <i
            :class="isImporting ? 'pi-spin pi-spinner' : 'pi-upload'"
            class="pi p-button-icon p-button-icon-left"
          />
          <span class="p-button-label">
            <translated-text trans-key="admin.floor-plan.import" />
          </span>
        </p-button>
        <input
          ref="fileInput"
          :class="$style.fileInput"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          type="file"
          @change="handleImport"
        >
      </div>
    </div>

    <div v-if="0 < importErrors.length" :class="$style.importErrors">
      <strong>
        <translated-text trans-key="admin.floor-plan.import.failed" />
      </strong>
      <ul>
        <li v-for="error in importErrors" :key="error" v-text="error" />
      </ul>
    </div>

    <div v-if="0 < importWarnings.length" :class="$style.importWarnings">
      <ul>
        <li v-for="warning in importWarnings" :key="warning" v-text="warning" />
      </ul>
    </div>

    <floor-plan-svg
      v-if="plan"
      :booths="previewBooths"
      :class="$style.preview"
      :company-route="applicationRoute"
      :label="t('admin.floor-plan.preview')"
      :view-box="plan.viewBox"
    />

    <DataTable
      :value="rows"
      data-key="companyUid"
      responsive-layout="scroll"
      row-hover
    >
      <template #empty>
        <translated-text trans-key="admin.floor-plan.no-companies" />
      </template>

      <Column field="brandName" sortable>
        <template #header>
          <translated-text trans-key="admin.floor-plan.column.company" />
        </template>
        <template #body="{ data }">
          <nuxt-link :to="applicationRoute(data.companyUid)">
            <strong v-text="data.brandName" />
          </nuxt-link>
        </template>
      </Column>

      <Column field="boothNumber" header-style="width: 10rem" sortable>
        <template #header>
          <translated-text trans-key="admin.floor-plan.column.number" />
        </template>
        <template #body="{ data }">
          <InputText
            v-model="data.input"
            :aria-label="`${ t('admin.floor-plan.column.number') }: ${ data.brandName }`"
            :class="$style.boothInput"
            :disabled="data.isSaving || (!data.accepted && !data.boothNumber)"
            maxlength="8"
            @keydown.enter.prevent="handleSave(data)"
          />
        </template>
      </Column>

      <Column>
        <template #header>
          <translated-text trans-key="admin.floor-plan.column.status" />
        </template>
        <template #body="{ data }">
          <em v-if="!data.accepted" :class="$style.warning">
            <translated-text trans-key="admin.floor-plan.status.not-accepted" />
          </em>
          <em v-else-if="plan && data.boothNumber && !planNumbers.has(data.boothNumber)" :class="$style.warning">
            <translated-text trans-key="admin.floor-plan.status.not-on-plan" />
          </em>
          <em v-else-if="!data.boothNumber" :class="$style.muted">
            <translated-text trans-key="admin.floor-plan.status.no-booth" />
          </em>
        </template>
      </Column>

      <Column header-style="width: 8rem">
        <template #body="{ data }">
          <p-button
            :disabled="!isDirty(data)"
            :loading="data.isSaving"
            class="p-button-secondary"
            @click="handleSave(data)"
          >
            <translated-text trans-key="form.save" />
          </p-button>
        </template>
      </Column>
    </DataTable>
  </app-max-width-container>
</template>

<script lang="ts" setup>
  import {
    useRoute,
  } from "vue-router";
  import {
    useToast,
  } from "primevue/usetoast";
  import DataTable from "primevue/datatable";
  import Column from "primevue/column";
  import InputText from "primevue/inputtext";
  import AppMaxWidthContainer from "~/components/AppMaxWidthContainer.vue";
  import TranslatedText from "~/components/TranslatedText.vue";
  import FloorPlanSvg from "~/components/floor-plan/FloorPlanSvg.vue";
  import useTitle from "~/composables/useTitle";
  import {
    useMutation,
    useQuery,
  } from "~/composables/useQuery";
  import {
    useTranslationsStore,
  } from "~/store/translations";
  import {
    useSeasonsStore,
  } from "~/store/seasons";
  import {
    computed,
    onMounted,
    ref,
    useRuntimeConfig,
  } from "#imports";
  import {
    graphql,
  } from "~/graphql/client";

  type Application = {
    companyUid: string,
    brandName: string,
    boothNumber?: string | null,
    accepted: boolean,
    boothApproved: boolean,
    logoUrl?: string | null,
  };

  type Row = Application & {
    input: string,
    isSaving: boolean,
  };

  const ATTRIBUTE_KEYS = [
    "admin.floor-plan.preview",
    "admin.floor-plan.column.number",
    "admin.floor-plan.save.success",
    "admin.floor-plan.save.error",
    "admin.floor-plan.import.success",
  ];

  useTitle("admin.floor-plan.title");

  const route = useRoute();
  const toast = useToast();
  const translationsStore = useTranslationsStore();
  const seasonsStore = useSeasonsStore();
  const t = (key: string) => translationsStore.translation(key);

  onMounted(() => ATTRIBUTE_KEYS.forEach((key) => translationsStore.reportIfMissing(key)));

  const season = route.params.season as string;
  const seasonName = computed(() => seasonsStore.season?.name ?? "");
  const applicationRoute = (company: string) => ({ name: "admin-season-season-applications-company-edit", params: { season, company } });
  const exportUrl = `${ useRuntimeConfig().public.API_BASE }/admin/floor-plan/${ season }/export/booths.xlsx`;

  const floorPlanData = await useQuery({
    query: graphql(/* GraphQL */ `
      query PageAdminSeasonFloorPlan_Base($season: String!) {
        adminFloorPlan(season: $season) {
          plan {
            viewBox
            booths {
              number
              shapes {
                tag
                attrs {
                  x
                  y
                  width
                  height
                  points
                }
              }
            }
          }
          applications {
            companyUid
            brandName
            boothNumber
            accepted
            boothApproved
            logoUrl
          }
        }
      }
    `),
    variables: {
      season,
    },
  })().then((resp) => resp?.data?.adminFloorPlan ?? null);

  const plan = floorPlanData?.plan ?? null;
  const planNumbers = new Set((plan?.booths ?? []).map((booth) => booth.number));

  const toRows = (applications: Application[]): Row[] =>
    applications.map((application) => ({
      ...application,
      boothNumber: application.boothNumber ?? null,
      input: application.boothNumber ?? "",
      isSaving: false,
    }))
  ;

  const rows = ref<Row[]>(toRows(floorPlanData?.applications ?? []));

  // Same as normalizeBoothNumber on the server, so "05" for booth 5 is not a change
  const normalizeBoothNumber = (value: string) => value.trim().toUpperCase().replace(/^0+(?=\d)/, "");

  const isDirty = (row: Row) => normalizeBoothNumber(row.input) !== (row.boothNumber ?? "");
  const byBoothNumber = computed(() => new Map(
    rows.value
      .filter((row) => row.boothNumber)
      .map((row) => [ row.boothNumber!, row ]),
  ));

  const assignedCount = computed(() => (plan?.booths ?? []).filter((booth) => byBoothNumber.value.has(booth.number)).length);

  const previewBooths = computed(() => (plan?.booths ?? []).map((booth) => {
    const holder = byBoothNumber.value.get(booth.number);

    return {
      ...booth,
      company: holder ? { uid: holder.companyUid, brandName: holder.brandName, logoUrl: holder.logoUrl } : null,
    };
  }));

  const setBoothNumber = useMutation(graphql(/* GraphQL */ `
    mutation PageAdminSeasonFloorPlan_SetBoothNumber($season: String!, $company: String!, $boothNumber: String) {
      setCompanyApplicationBoothNumber(season: $season, company: $company, boothNumber: $boothNumber) {
        boothNumber
        errors {
          field
          message
        }
      }
    }
  `));

  const handleSave = async (row: Row) => {
    if (!isDirty(row) || row.isSaving) {
      return;
    }

    row.isSaving = true;
    const resp = await setBoothNumber({
      season,
      company: row.companyUid,
      boothNumber: row.input.trim() || null,
    }).then((resp) => resp?.data?.setCompanyApplicationBoothNumber ?? null);
    row.isSaving = false;

    if (!resp || resp.errors?.length) {
      toast.add({
        severity: "error",
        summary: t("admin.floor-plan.save.error"),
        detail: resp?.errors?.map((error) => error.message).join("\n"),
        closable: true,
        life: 6000,
      });
      return;
    }

    row.boothNumber = resp.boothNumber ?? null;
    row.input = resp.boothNumber ?? "";

    toast.add({
      severity: "success",
      summary: t("admin.floor-plan.save.success"),
      closable: true,
      life: 2000,
    });
  };

  const fileInput = ref<HTMLInputElement | null>(null);
  const isImporting = ref(false);
  const importErrors = ref<string[]>([]);
  const importWarnings = ref<string[]>([]);

  const importBoothNumbers = useMutation(graphql(/* GraphQL */ `
    mutation PageAdminSeasonFloorPlan_ImportBoothNumbers($season: String!, $file: Upload!) {
      importBoothNumbers(season: $season, file: $file) {
        updated
        errors
        warnings
        applications {
          companyUid
          brandName
          boothNumber
          accepted
          boothApproved
          logoUrl
        }
      }
    }
  `));

  const handleImport = async (event: Event) => {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";

    if (!file) {
      return;
    }

    isImporting.value = true;
    importErrors.value = [];
    importWarnings.value = [];
    const resp = await importBoothNumbers({
      season,
      file,
    }).then((resp) => resp?.data?.importBoothNumbers ?? null);
    isImporting.value = false;

    if (!resp) {
      importErrors.value = [ t("admin.floor-plan.save.error") ];
      return;
    }

    importErrors.value = resp.errors;
    importWarnings.value = resp.warnings;

    if (resp.applications) {
      rows.value = toRows(resp.applications);
    }

    if (0 === resp.errors.length) {
      toast.add({
        severity: "success",
        summary: `${ t("admin.floor-plan.import.success") }: ${ resp.updated }`,
        closable: true,
        life: 4000,
      });
    }
  };
</script>

<style lang="scss" module>
  @import "assets/styles/include";

  .toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    margin-bottom: 1rem;
    gap: 1rem;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: .5rem;

    > :global(.p-button) {
      flex-shrink: 0;
    }
  }

  .fileInput {
    display: none;
  }

  .importErrors {
    margin-bottom: 1rem;
    padding: .75rem 1rem;
    color: $fer-error;
    border: 1px solid $fer-error;
    border-radius: 4px;
  }

  .importWarnings {
    margin-bottom: 1rem;
    padding: .75rem 1rem;
    border-radius: 4px;
    background: $fer-gray;
  }

  .preview {
    margin-bottom: 1.5rem;
  }

  .boothInput {
    width: 100%;
  }

  .muted {
    opacity: .7;
  }

  .warning {
    color: $fer-error;
  }
</style>
