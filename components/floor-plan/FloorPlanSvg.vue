<template>
  <div :class="$style.scroller">
    <div :class="$style.canvas">
      <svg
        :aria-label="label"
        :class="$style.svg"
        :viewBox="viewBox.join(' ')"
        role="group"
        xmlns="http://www.w3.org/2000/svg"
      >
        <template v-for="booth in drawnBooths" :key="booth.number">
          <a
            v-if="booth.company"
            :aria-label="booth.company.brandName"
            :class="[$style.booth, $style.boothAssigned, booth.logoUrl && $style.boothWithLogo, active?.number === booth.number && $style.boothActive]"
            :href="booth.href"
            @blur="clearActive(booth.number)"
            @click="handleClick($event, booth.company.uid)"
            @focus="setActive(booth.number, 0)"
            @mouseleave="clearActive(booth.number)"
          >
            <g
              v-for="(shape, index) in booth.shapes"
              :key="index"
              @mouseenter="setActive(booth.number, index)"
            >
              <rect v-if="'rect' === shape.tag" :class="$style.shape" v-bind="shape.rect" />
              <polygon v-else :class="$style.shape" :points="shape.points" />
              <template v-if="booth.logoUrl && index === booth.logoShape">
                <image
                  :class="$style.logo"
                  :height="shape.logo.height"
                  :href="booth.logoUrl"
                  :width="shape.logo.width"
                  :x="shape.logo.x"
                  :y="shape.logo.y"
                  preserveAspectRatio="xMidYMid meet"
                  @error="failedLogos.add(booth.logoUrl)"
                />
                <text
                  :class="[$style.number, $style.numberCorner]"
                  :font-size="shape.cornerFontSize"
                  :x="shape.logo.x"
                  :y="shape.box.y + shape.inset"
                  aria-hidden="true"
                  v-text="booth.number"
                />
              </template>
              <text
                v-else
                :class="$style.number"
                :font-size="shape.fontSize"
                :x="shape.cx"
                :y="shape.cy"
                aria-hidden="true"
                v-text="booth.number"
              />
            </g>
          </a>
          <g
            v-else
            :class="[$style.booth, $style.boothFree]"
          >
            <g v-for="(shape, index) in booth.shapes" :key="index">
              <rect v-if="'rect' === shape.tag" :class="$style.shape" v-bind="shape.rect" />
              <polygon v-else :class="$style.shape" :points="shape.points" />
              <text
                :class="$style.number"
                :font-size="shape.fontSize"
                :x="shape.cx"
                :y="shape.cy"
                v-text="booth.number"
              />
            </g>
          </g>
        </template>

        <g :class="$style.outlines" aria-hidden="true">
          <template v-for="outline in outlines" :key="outline.key">
            <rect v-if="'rect' === outline.tag" :class="outline.withLogo && $style.outlineLogo" v-bind="outline.rect" />
            <polygon v-else :class="outline.withLogo && $style.outlineLogo" :points="outline.points" />
          </template>
        </g>

        <g
          v-if="activeBooth"
          :class="[$style.highlight, activeBooth.logoUrl && $style.highlightLogo]"
          aria-hidden="true"
        >
          <template v-for="(shape, index) in activeBooth.shapes" :key="index">
            <rect v-if="'rect' === shape.tag" v-bind="shape.rect" />
            <polygon v-else :points="shape.points" />
          </template>
        </g>
      </svg>

      <div
        v-if="tooltip"
        :class="$style.tooltip"
        :style="tooltip.style"
        aria-hidden="true"
        v-text="tooltip.text"
      />
    </div>
  </div>
</template>

<script lang="ts" setup>
  import type {
    RouteLocationRaw,
  } from "vue-router";
  import {
    computed,
    navigateTo,
    reactive,
    ref,
    useRouter,
  } from "#imports";

  type ShapeAttrs = {
    x?: number | null,
    y?: number | null,
    width?: number | null,
    height?: number | null,
    points?: number[][] | null,
  };

  type FloorPlanSvgBooth = {
    number: string,
    shapes: { tag: string, attrs: ShapeAttrs, }[],
    company?: { uid: string, brandName: string, logoUrl?: string | null, } | null,
  };

  type Props = {
    viewBox: number[],
    booths: FloorPlanSvgBooth[],
    label: string,
    companyRoute?: (uid: string) => RouteLocationRaw,
  };

  const props = withDefaults(defineProps<Props>(), {
    companyRoute: (uid: string): RouteLocationRaw => ({ name: "company-uid", params: { uid } }),
  });

  const router = useRouter();
  const failedLogos = reactive(new Set<string>());

  const shapeBox = (attrs: ShapeAttrs) => {
    if (attrs.points?.length) {
      const xs = attrs.points.map(([ x ]) => x);
      const ys = attrs.points.map(([ , y ]) => y);
      const x = Math.min(...xs);
      const y = Math.min(...ys);

      return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
    }

    return {
      x: attrs.x ?? 0,
      y: attrs.y ?? 0,
      width: attrs.width ?? 0,
      height: attrs.height ?? 0,
    };
  };

  const drawnBooths = computed(() => {
    const boxes = props.booths.flatMap((booth) => booth.shapes.map((shape) => shapeBox(shape.attrs)));
    const sides = boxes.map((box) => Math.min(box.width, box.height)).sort((a, b) => a - b);
    const typicalSide = sides[Math.floor(sides.length / 2)] ?? 10;
    const maxFontSize = typicalSide * 0.55;

    return props.booths.map((booth) => {
      const logoUrl = booth.company?.logoUrl && !failedLogos.has(booth.company.logoUrl) ? booth.company.logoUrl : null;
      const shapes = booth.shapes.map((shape) => {
        const box = shapeBox(shape.attrs);
        const side = Math.min(box.width, box.height);
        const inset = side * 0.1;
        const cornerFontSize = Math.min(side * 0.22, maxFontSize * 0.5);
        const top = box.y + inset + cornerFontSize * 1.3;

        return {
          tag: shape.tag,
          rect: box,
          points: (shape.attrs.points ?? []).map((point) => point.join(",")).join(" "),
          box,
          cx: box.x + box.width / 2,
          cy: box.y + box.height / 2,
          fontSize: Math.min(side * 0.45, maxFontSize),
          inset,
          cornerFontSize,
          logo: {
            x: box.x + inset,
            y: top,
            width: Math.max(box.width - inset * 2, 0),
            height: Math.max(box.y + box.height - inset - top, 0),
          },
        };
      });
      const areas = shapes.map((shape) => shape.box.width * shape.box.height);

      return {
        number: booth.number,
        company: booth.company ?? null,
        href: booth.company ? router.resolve(props.companyRoute(booth.company.uid)).href : undefined,
        logoUrl,
        logoShape: areas.indexOf(Math.max(...areas)),
        shapes,
      };
    });
  });

  const active = ref<{ number: string, shape: number, } | null>(null);

  const setActive = (number: string, shape: number) => {
    active.value = { number, shape };
  };

  const clearActive = (number: string) => {
    if (active.value?.number === number) {
      active.value = null;
    }
  };

  const outlines = computed(() =>
    drawnBooths.value
      .flatMap((booth) => booth.shapes.map((shape, index) => ({
        key: `${ booth.number }-${ index }`,
        tag: shape.tag,
        rect: shape.rect,
        points: shape.points,
        withLogo: Boolean(booth.logoUrl),
      })))
      .sort((a, b) => Number(a.withLogo) - Number(b.withLogo)),
  );

  const activeBooth = computed(() => {
    const current = active.value;

    return current ? drawnBooths.value.find((booth) => booth.number === current.number && booth.company) ?? null : null;
  });

  const tooltip = computed(() => {
    const current = active.value;
    const booth = activeBooth.value;
    const shape = booth?.shapes[current!.shape] ?? booth?.shapes[0];

    if (!booth?.company || !shape) {
      return null;
    }

    const [ vx, vy, vw, vh ] = props.viewBox;

    return {
      text: booth.company.brandName,
      style: {
        left: `${ ((shape.box.x + shape.box.width / 2 - vx) / vw) * 100 }%`,
        top: `${ ((shape.box.y - vy) / vh) * 100 }%`,
      },
    };
  });

  const handleClick = (event: MouseEvent, uid: string) => {
    if (event.defaultPrevented || 0 !== event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }

    event.preventDefault();
    void navigateTo(props.companyRoute(uid));
  };
</script>

<style lang="scss" module>
  @import "assets/styles/include";

  .scroller {
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
  }

  .canvas {
    position: relative;
    min-width: 720px;
  }

  .svg {
    display: block;
    width: 100%;
    height: auto;
  }

  .shape {
    transition: fill .15s ease;
    stroke: none;
  }

  .outlines {
    pointer-events: none;
    fill: none;
    stroke: $fer-white;
    stroke-width: 1;
  }

  .outlineLogo {
    stroke: $fer-dark-blue;
  }

  .highlight {
    pointer-events: none;
    fill: none;
    stroke: $fer-dark-blue;
    stroke-width: 2;
  }

  .highlightLogo {
    stroke: $fer-yellow;
    stroke-width: 3;
  }

  .number {
    font-family: $font-stack;
    font-weight: 700;
    pointer-events: none;
    dominant-baseline: central;
    text-anchor: middle;
  }

  .booth {
    outline: none;
  }

  .boothAssigned {
    cursor: pointer;

    .shape {
      fill: $fer-dark-blue;
    }

    .number {
      fill: $fer-white;
    }

    &:hover,
    &:focus-visible,
    &.boothActive {

      .shape {
        fill: $fer-yellow;
      }

      .number {
        fill: $fer-dark-blue;
      }
    }
  }

  .boothAssigned.boothWithLogo {

    .shape,
    &:hover .shape,
    &:focus-visible .shape,
    &.boothActive .shape {
      fill: $fer-white;
    }

    .number {
      fill: $fer-dark-blue;
    }
  }

  .logo {
    pointer-events: none;
  }

  .numberCorner {
    font-weight: 600;
    dominant-baseline: hanging;
    text-anchor: start;
  }

  .boothFree {

    .shape {
      fill: $fer-gray;
    }

    .number {
      fill: #a19e97;
    }
  }

  .tooltip {
    font-size: .875rem;
    font-weight: 600;
    position: absolute;
    z-index: 1;
    padding: .25rem .5rem;
    white-space: nowrap;
    pointer-events: none;
    color: $fer-white;
    border-radius: 4px;
    background: $fer-black;
    transform: translate(-50%, calc(-100% - 6px));
  }
</style>
