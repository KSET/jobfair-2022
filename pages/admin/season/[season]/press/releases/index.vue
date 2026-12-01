<template>
  <app-max-width-container :class="$style.container">
    <h1>
      {{ seasonName }} / <translated-text trans-key="press.header" />
    </h1>

    <div>
      <h3>
        <translated-text trans-key="press.for-media" />
      </h3>
      <ul>
        <li v-for="pressRelease in pressReleases" :key="pressRelease.uid">
          <div :class="$style.item">
            <time
              :datetime="pressRelease.published.toISOString()"
              :title="pressRelease.published.toLocaleDateString()"
              v-text="formatDate(pressRelease.published)"
            />
            <span v-text="pressRelease.title" />
            <nuxt-link :to="{ name: 'admin-season-season-press-releases-uid-edit', params: { uid: pressRelease.uid } }">
              Edit
            </nuxt-link>
            <button
              :class="$style.deleteButton"
              :disabled="isLoading"
              type="button"
              @click="handleDelete(pressRelease)"
            >
              Delete
            </button>
          </div>
        </li>
        <li>
          <nuxt-link :to="{ name: 'admin-season-season-press-releases-new' }">
            New
          </nuxt-link>
        </li>
      </ul>
    </div>
  </app-max-width-container>
</template>

<script lang="ts">
  import {
    defineComponent,
    computed,
    ref,
    useTitle,
    useQuery,
    useMutation,
  } from "#imports";
  import {
    DeletePressRelease,
    type IDeletePressReleaseMutation,
    type IDeletePressReleaseMutationVariables,
    type IPressReleasesQuery,
    type IPressReleasesQueryVariables,
    PressReleases,
  } from "~/graphql/schema";
  import {
    AppMaxWidthContainer,
    TranslatedText,
    NuxtLink,
  } from "#components";
  import {
    useSeasonsStore,
  } from "~/store/seasons";
  import {
    useTranslationsStore,
  } from "~/store/translations";

  export default defineComponent({
    name: "PageAdminSeasonPressReleases",

    components: {
      AppMaxWidthContainer,
      TranslatedText,
      NuxtLink,
    },

    async setup() {
      const translationStore = useTranslationsStore();
      const seasonsStore = useSeasonsStore();

      const title = computed(() => `Admin - ${ seasonsStore.season?.name ?? "" } - ${ translationStore.capitalizedTranslation("press.header") }`);
      useTitle(title, false);

      const fetchReleases =
        () =>
          useQuery<IPressReleasesQuery, IPressReleasesQueryVariables>({
            query: PressReleases,
            variables: {
              season: seasonsStore.season!.uid!,
            },
          })().then((res) =>
            res
              ?.data
              ?.pressReleases
              .map((x) => ({
                ...x,
                published: new Date(x.published as string),
              }))
            ?? []
          ,
          )
      ;

      const pressReleases = ref(await fetchReleases());
      const isLoading = ref(false);

      return {
        pressReleases,
        isLoading,
        async handleDelete(pressRelease: { uid: string, title: string, }) {
          if (!window.confirm(`Delete "${ pressRelease.title }"?`)) {
            return;
          }

          isLoading.value = true;

          const resp = await useMutation<IDeletePressReleaseMutation, IDeletePressReleaseMutationVariables>(DeletePressRelease)({
            uid: pressRelease.uid,
          }).then((res) => res?.data?.deletePressRelease ?? false);

          if (!resp) {
            alert("Failed to delete press release.");
          }

          pressReleases.value = await fetchReleases();

          isLoading.value = false;
        },
        formatDate: (date: Date) => `${ date.getDate() }. ${ date.getMonth() + 1 }. ${ date.getFullYear() }.`,
        seasonName: computed(() => seasonsStore.season!.name),
      };
    },
  });
</script>

<style lang="scss" module>
  @import "assets/styles/include";

  .container {

    .item {
      display: flex;
      gap: .5em;
    }

    .deleteButton {
      padding: 0;
      cursor: pointer;
      color: $fer-error;
      border: none;
      background: none;
      font: inherit;

      &:disabled {
        cursor: wait;
        opacity: .5;
      }
    }
  }
</style>
