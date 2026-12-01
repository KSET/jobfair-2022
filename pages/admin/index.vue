<template>
  <app-max-width-container :class="$style.container">
    <h1>
      Admin
    </h1>

    <div>
      <h2>Prijevodi</h2>

      <dl>
        <dd>
          <strong>
            <nuxt-link :to="{ name: 'admin-translations' }">
              Uredi
            </nuxt-link>
          </strong>
        </dd>
      </dl>
    </div>

    <div>
      <h2>Korisnici</h2>

      <dl>
        <dd>
          <strong>
            <nuxt-link :to="{ name: 'admin-users' }">
              Uredi
            </nuxt-link>
          </strong>
        </dd>
        <dd>
          <strong>
            <nuxt-link :to="{ name: 'admin-users-event-log' }">
              Pregledaj logove
            </nuxt-link>
          </strong>
        </dd>
        <dd>
          <strong>
            <nuxt-link
              :to="{ name: 'admin-users-scanners' }"
            >
              Ljudi koji skeniraju
            </nuxt-link>
          </strong>
        </dd>
        <dd>
          <strong>
            <nuxt-link :to="{ name: 'admin-users-faculty-stats' }">
              Statistika po fakultetima
            </nuxt-link>
          </strong>
        </dd>
        <dd>
          <strong>
            <nuxt-link :to="{ name: 'admin-users-faculty-mapper' }">
              Mapiranje fakulteta
            </nuxt-link>
          </strong>
        </dd>
      </dl>
    </div>

    <div>
      <h2>Firme</h2>

      <dl>
        <dd>
          <strong>
            <nuxt-link :to="{ name: 'admin-companies' }">
              Uredi
            </nuxt-link>
          </strong>
        </dd>
        <dd>
          <nuxt-link :to="{ name: 'admin-companies-recheck' }">
            Provjera podataka (VIES)
          </nuxt-link>
        </dd>
      </dl>
    </div>

    <div>
      <h2>Novosti</h2>

      <dl>
        <dd>
          <strong>
            <nuxt-link :to="{ name: 'admin-news' }">
              Uredi
            </nuxt-link>
          </strong>
        </dd>
      </dl>
    </div>

    <div>
      <h2>PR</h2>

      <dl>
        <dd>
          <strong>
            <nuxt-link :to="{ name: 'admin-pr-qr' }">
              Generiraj Job Fair QR kod
            </nuxt-link>
          </strong>
        </dd>
        <dd>
          <strong>
            <nuxt-link :to="{ name: 'admin-pr-analytics' }">
              Analytics
            </nuxt-link>
          </strong>
        </dd>
        <dd>
          <strong>
            <nuxt-link :to="{ name: 'admin-pr-gallery' }">
              Uredi galeriju
            </nuxt-link>
          </strong>
        </dd>
      </dl>
    </div>

    <div>
      <h2>Industrije</h2>

      <dl>
        <dd>
          <strong>
            <nuxt-link :to="{ name: 'admin-industries' }">
              Uredi
            </nuxt-link>
          </strong>
        </dd>
      </dl>
    </div>

    <div>
      <h2>Sezone</h2>

      <fieldset
        v-for="season in seasons"
        :id="`season-${ season.uid }`"
        :key="season.uid"
        class="mb-3"
      >
        <legend v-text="season.name" />

        <Panel
          :collapsed="!season.selected"
        >
          <template #header>
            <strong>
              Uredi datume
            </strong>

            <p-button
              icon="pi pi-chevron-down"
              class="p-button-text p-button-rounded p-button-secondary ml-auto"
              :class="{
                [$style.toggleButton]: true,
                [$style.toggleButtonActive]: season.selected,
              }"
              @click="season.selected = !season.selected"
            />
          </template>
          <edit-season
            :season="season"
            :uid="season.uid"
            @delete="refreshSeasons"
            @save="refreshSeasons"
          />
        </Panel>

        <h2>Prijave</h2>
        <ul>
          <li>
            <nuxt-link
              :to="{ name: 'admin-season-season-applications', params: { season: season.uid } }"
            >
              Prijave
            </nuxt-link>
          </li>
          <li>
            <nuxt-link
              :to="{ name: 'admin-season-season-applications-talk-categories', params: { season: season.uid } }"
            >
              Kategorije talkova
            </nuxt-link>
          </li>
          <li>
            <nuxt-link
              :to="{ name: 'admin-season-season-applications-cocktail-types', params: { season: season.uid } }"
            >
              Ponuda koktela
            </nuxt-link>
          </li>
          <li>
            <nuxt-link
              :to="{ name: 'admin-season-season-applications-approval', params: { season: season.uid } }"
            >
              Odobri
            </nuxt-link>
          </li>
          <li>
            <nuxt-link
              :to="{ name: 'admin-season-season', params: { season: season.uid } }"
            >
              Partneri i sponzori
            </nuxt-link>
          </li>
          <li>
            <nuxt-link
              :to="{ name: 'admin-season-season-applications-export', params: { season: season.uid } }"
            >
              Export
            </nuxt-link>
          </li>
          <li>
            <nuxt-link
              :to="{ name: 'admin-season-season-applications-summer-internships-api', params: { season: season.uid } }"
            >
              Ljetne prakse API
            </nuxt-link>
          </li>
          <li>
            <nuxt-link
              :to="{ name: 'admin-season-season-account-managers', params: { season: season.uid } }"
            >
              <translated-text trans-key="admin.account-managers.link" />
            </nuxt-link>
          </li>
          <li>
            <nuxt-link
              :to="{ name: 'admin-season-season-floor-plan', params: { season: season.uid } }"
            >
              <translated-text trans-key="admin.floor-plan.link" />
            </nuxt-link>
          </li>
        </ul>

        <h2>Event</h2>
        <ul>
          <li>
            <nuxt-link
              :to="{ name: 'admin-season-season-other-content', params: { season: season.uid } }"
            >
              Other Content
            </nuxt-link>
          </li>
          <li>
            <nuxt-link
              :to="{ name: 'admin-season-season-schedule', params: { season: season.uid } }"
            >
              Raspored
            </nuxt-link>
          </li>
          <li>
            <nuxt-link
              :to="{ name: 'admin-season-season-reservations', params: { season: season.uid } }"
            >
              Rezervacije
            </nuxt-link>
          </li>
          <li>
            <nuxt-link
              :to="{ name: 'admin-season-season-stats', params: { season: season.uid } }"
            >
              Statistike
            </nuxt-link>
          </li>
          <li>
            <nuxt-link
              :to="{ name: 'admin-season-season-reservations-scanned', params: { season: season.uid } }"
            >
              Skenirani
            </nuxt-link>
          </li>
          <li>
            <nuxt-link
              :to="{ name: 'admin-season-season-quest-applicants', params: { season: season.uid } }"
            >
              Quest statistika
            </nuxt-link>
          </li>
          <li>
            <nuxt-link
              :to="{ name: 'admin-season-season-applications-feedback', params: { season: season.uid } }"
            >
              Feedback
            </nuxt-link>
          </li>
          <li>
            <h3>Ocjenjivanje</h3>
            <ul>
              <li>
                <nuxt-link :to="{ name: 'admin-season-season-ratings-qr-codes', params: { season: season.uid } }">
                  QR Kodovi
                </nuxt-link>
              </li>
              <li>
                <nuxt-link :to="{ name: 'admin-season-season-ratings-companies', params: { season: season.uid } }">
                  Ocjene
                </nuxt-link>
              </li>
            </ul>
          </li>
          <li>
            <h3>Debata</h3>
            <ul>
              <li>
                <nuxt-link :to="{ name: 'admin-season-season-live-vote-results', params: { season: season.uid } }">
                  Rezultati (moderator)
                </nuxt-link>
              </li>
              <li>
                <nuxt-link :to="{ name: 'live-vote-season', params: { season: season.uid } }" target="_blank">
                  Glasanje (javna stranica)
                </nuxt-link>
              </li>
              <li>
                <nuxt-link :to="{ name: 'live-vote-season-view-live-vote-results', params: { season: season.uid } }" target="_blank">
                  Prikaz rezultata (projektor)
                </nuxt-link>
              </li>
            </ul>
          </li>
        </ul>

        <h2>PR</h2>
        <ul>
          <li>
            <nuxt-link
              :to="{ name: 'admin-season-season-press-releases', params: { season: season.uid } }"
            >
              <translated-text trans-key="press.for-media" />
            </nuxt-link>
          </li>
        </ul>
      </fieldset>

      <fieldset>
        <legend>New</legend>

        <edit-season
          @save="refreshSeasons"
        />
      </fieldset>
    </div>
  </app-max-width-container>
</template>
<script lang="ts">
  import {
    defineComponent,
    reactive,
    ref,
  } from "vue";
  import {
    gql,
  } from "@urql/core";
  import Tooltip from "primevue/tooltip";
  import Panel from "primevue/panel";
  import AppMaxWidthContainer from "~/components/AppMaxWidthContainer.vue";
  import useTitle from "~/composables/useTitle";
  import {
    useQuery,
  } from "~/composables/useQuery";
  import {
    AdminInitialData,
    type IAdminInitialDataQueryVariables,
    type IAdminInitialDataQuery,
  } from "~/graphql/schema";
  import EditSeason from "~/components/page/admin/edit-season.vue";

  export default defineComponent({
    name: "PageAdminHome",

    components: {
      EditSeason,
      AppMaxWidthContainer,
      Panel,
    },

    directives: {
      tooltip: Tooltip,
    },

    async setup() {
      useTitle("Admin", false);

      const res = await useQuery<IAdminInitialDataQuery, IAdminInitialDataQueryVariables>({
        query: AdminInitialData,
      })().then((res) => res?.data);

      const seasons = ref((res?.seasons || []).map((x) => ({ ...x, selected: false })).map(reactive));

      return {
        seasons,
        formatDate: (date: Date) => `${ date.getDate() }. ${ date.getMonth() + 1 }. ${ date.getFullYear() }.`,
        async refreshSeasons() {
          const resp = await useQuery<{
            seasons: NonNullable<IAdminInitialDataQuery["seasons"]>,
          }, never>({
            query: gql`
            query {
              seasons(orderBy: { endsAt: desc }) {
                  uid
                  name
                  startsAt
                  endsAt
                  applicationsFrom
                  applicationsUntil
                  showParticipantsFrom
                  showParticipantsUntil
                  showPartnersFrom
                  showPartnersUntil
                  showSponsorsFrom
                  showSponsorsUntil
                  showSummerInternshipsFrom
                  showSummerInternshipsUntil
                  eventFrom
                  eventUntil
                  feedbackFrom
                  feedbackUntil
              }
            }
          `,
          })();

          seasons.value = (resp?.data?.seasons || []).map((x) => reactive({ ...x, selected: false }));
        },
      };
    },
  });
</script>

<style lang="scss" module>
  @import "assets/styles/include";

  .container {

    .toggleButton {
      transition-property: transform;

      &.toggleButtonActive {
        transform: rotate(180deg);
      }
    }

    .statistics {
      display: flex;
      flex-direction: column;
      width: fit-content;
      margin-left: 1.5rem;
      padding-left: .875rem;
      border-left: 2px solid #{$fer-yellow};
      gap: 1rem;

      > div {

        > strong {

          &::after {
            content: ": ";
          }
        }

        > dl {
          margin: 0 1rem;

          dd {
            margin: 0;

            > span {
              font-style: italic;

              &::after {
                content: ": ";
              }
            }
          }
        }
      }
    }
  }
</style>
