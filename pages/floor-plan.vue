<template>
  <app-max-width-container>
    <h1>
      <translated-text trans-key="floor-plan.header" />
    </h1>

    <p>
      <translated-text trans-key="floor-plan.text" />
    </p>

    <floor-plan-svg
      :booths="floorPlan.booths"
      :label="svgLabel"
      :view-box="floorPlan.viewBox"
    />
  </app-max-width-container>
</template>

<script lang="ts" setup>
  import AppMaxWidthContainer from "~/components/AppMaxWidthContainer.vue";
  import TranslatedText from "~/components/TranslatedText.vue";
  import FloorPlanSvg from "~/components/floor-plan/FloorPlanSvg.vue";
  import useTitle from "~/composables/useTitle";
  import {
    useSeasonsStore,
  } from "~/store/seasons";
  import {
    useTranslationsStore,
  } from "~/store/translations";
  import {
    computed,
    createError,
    onMounted,
    useQuery,
  } from "#imports";
  import {
    graphql,
  } from "~/graphql/client";

  const SVG_LABEL_KEY = "floor-plan.svg-label";

  useTitle("floor-plan.header");

  const seasonsStore = useSeasonsStore();
  const translationsStore = useTranslationsStore();

  if (!seasonsStore.areParticipantsShown) {
    throw createError({ statusCode: 404, statusMessage: "Page Not Found" });
  }

  const floorPlan =
    await useQuery({
      query: graphql(/* GraphQL */ `
        query PageFloorPlan_Base {
          floorPlan {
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
              company {
                uid
                brandName
                logoUrl
              }
            }
          }
        }
      `),
    })()
      .then((x) => x?.data?.floorPlan ?? null)
  ;

  if (!floorPlan) {
    throw createError({ statusCode: 404, statusMessage: "Page Not Found" });
  }

  const svgLabel = computed(() => translationsStore.translation(SVG_LABEL_KEY));

  onMounted(() => translationsStore.reportIfMissing(SVG_LABEL_KEY));
</script>
