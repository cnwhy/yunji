<template>
    <img v-if="pSrc !== undefined" ref="imgRef" v-bind="$attrs" :data-status="status" :data-k="0" :src="pSrc"
        :class="classes" :style="pStyle" />
    <img ref="realImgRef" v-if="shouldRenderRealImg" v-bind="{ ...$attrs, ...finalImgProps }" :data-status="status" :data-k="1"
        :src="src" />
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount, useAttrs, type ImgHTMLAttributes, type StyleValue } from 'vue';
import { getDataUrlTextSvg } from '~/utils';

// 禁用透传组件根节点属性（交由内部的 img 元素分别手动绑定）
defineOptions({
    inheritAttrs: false
});

// 类型声明
export interface ImgPlaceholder {
    init?: string | false;
    nosrc?: string | false;
    loading?: string | false;
    error?: string | false;
}

export interface ImageProps {
    src?: string;
    alt?: string;
    lazy?: boolean;
    imgPlaceholder?: ImgPlaceholder | false;
}

// 属性定义
const props = withDefaults(defineProps<ImageProps>(), {
    src: '',
    alt: '',
    lazy: false,
    imgPlaceholder: undefined,
});

// 事件定义
const emit = defineEmits<{
    (e: 'error', event: Event): void;
    (e: 'nosrc'): void;
}>();

// 基础变量
const baseClassName = 'core-image';
const { t } = useI18n();
// 占位图文字按当前语言生成（响应式）
const imgPlaceholders = computed(() => ({
    init: getDataUrlTextSvg(t('image.default'), undefined, undefined, 'error'),
    nosrc: getDataUrlTextSvg(t('image.empty'), undefined, undefined, 'error'),
    loading: getDataUrlTextSvg(t('image.loading'), undefined, undefined, 'loading'),
    error: getDataUrlTextSvg(t('image.error'), undefined, undefined, 'error'),
}));

// 状态声明
const imgRef = ref<HTMLImageElement | null>(null);
const status = ref<string>('init');
const ready = ref<boolean>(!props.lazy);
const realImgRef = ref<HTMLImageElement | null>(null);

// 提取系统样式/自定义样式合并
const attrs = useAttrs();
const classes = computed(() => [baseClassName, attrs.class]);

// 1. 核心计算属性：生成占位图、样式以及最终图片的特殊 Props
const computedImageMeta = computed(() => {
    const userStyle = (attrs.style as Record<string, any>) || {};
    const placeholderStyle: StyleValue = {
        objectFit: 'contain',
        objectPosition: 'center center',
        // backgroundColor: '#F7F8FA',
        ...userStyle,
    };

    const { init, nosrc, loading, error } = props.imgPlaceholder || {};
    const noPlaceholder =
        props.imgPlaceholder === false ||
        [init, nosrc, loading, error].every((v) => v === null || v === false);

    if (noPlaceholder) {
        if (ready.value) {
            return { pSrc: undefined, pStyle: userStyle, imgProps: {} };
        } else {
            return { pSrc: '', pStyle: placeholderStyle, imgProps: {} };
        }
    }

    function getStatusSrc(pImg: string | undefined | false, dImg: string): string | undefined {
        if (status.value === 'init' && init === false) return '';
        return pImg === undefined ? dImg : pImg ? pImg : undefined;
    }

    function getSrc(currentStatus: string): string | undefined {
        if (currentStatus === 'init') return getStatusSrc(init, imgPlaceholders.value.init);
        if (currentStatus === 'nosrc') return getStatusSrc(nosrc, imgPlaceholders.value.nosrc) || getSrc('init');
        if (currentStatus === 'loading') return getStatusSrc(loading, imgPlaceholders.value.loading) || getSrc('init');
        if (currentStatus === 'error') {
            return getStatusSrc(error, props.alt ? getDataUrlTextSvg(props.alt, undefined, undefined, 'error') : imgPlaceholders.value.error) || getSrc('init');
        }
        return '';
    }

    const _pSrc = getSrc(status.value);
    let _imgProps: ImgHTMLAttributes = { class: classes.value, alt: props.alt };

    switch (status.value) {
        case 'init':
            return { pSrc: _pSrc, pStyle: placeholderStyle, imgProps: _imgProps };

        case 'loading':
            _imgProps = {
                onLoad: () => { status.value = 'success'; },
                onError: (e: Event) => {
                    emit('error', e);
                    status.value = 'error';
                },
            };
            if (_pSrc) {
                _imgProps.style = { display: 'none' };
            } else {
                _imgProps = {
                    style: userStyle,
                    class: classes.value,
                    alt: props.alt,
                    ..._imgProps,
                };
            }
            return { pSrc: _pSrc, pStyle: placeholderStyle, imgProps: _imgProps };

        case 'error':
        case 'nosrc':
            return { pSrc: _pSrc, pStyle: placeholderStyle, imgProps: _imgProps };

        case 'success':
            return { pSrc: undefined, pStyle: userStyle, imgProps: _imgProps };

        default:
            return { pSrc: props.src, pStyle: userStyle, imgProps: _imgProps };
    }
});

const pSrc = computed(() => computedImageMeta.value.pSrc);
const pStyle = computed(() => computedImageMeta.value.pStyle);
const finalImgProps = computed(() => computedImageMeta.value.imgProps);

const shouldRenderRealImg = computed(() => {
    return ['loading'].includes(status.value) || pSrc.value === undefined;
});

// 2. 懒加载监听逻辑
let hasBindEvents = false;
const onScrollAndResize = () => {
    const buffer = 0;
    if (imgRef.value) {
        const rect = imgRef.value.getBoundingClientRect();
        if (rect) {
            const { clientWidth, clientHeight } = document.documentElement;
            const { left: x, top: y, bottom: ex, right: ey } = rect;
            if (!(ex < 0 - buffer || x > clientWidth + buffer || ey < 0 - buffer || y > clientHeight + 0)) {
                ready.value = true;
                removeEvents();
            }
        }
    }
};

const removeEvents = () => {
    if (hasBindEvents) {
        window.removeEventListener('scroll', onScrollAndResize);
        window.removeEventListener('resize', onScrollAndResize);
        hasBindEvents = false;
    }
};

const syncCachedImageStatus = async () => {
    await nextTick();
    if (status.value === 'loading' && realImgRef.value?.complete) {
        status.value = realImgRef.value.naturalWidth > 0 ? 'success' : 'error';
    }
};

const initLazyLoader = () => {
    if (props.lazy && !ready.value) {
        window.addEventListener('scroll', onScrollAndResize);
        window.addEventListener('resize', onScrollAndResize);
        hasBindEvents = true;
        onScrollAndResize();
    }
};

onMounted(() => {
    initLazyLoader();
    syncCachedImageStatus();
});

onBeforeUnmount(() => {
    removeEvents();
});

// 3. 监听 ready 与 src 变换来控制当前图片生命周期状态
watch(
    [() => props.src, ready],
    ([newSrc, isReady]) => {
        if (isReady) {
            if (newSrc) {
                status.value = 'loading';
                syncCachedImageStatus();
            } else {
                status.value = 'nosrc';
                emit('nosrc');
            }
        }
    },
    { immediate: true }
);

// 向父组件暴露底层图片节点的引用（相当于 React 的 forwardRef/useImperativeHandle）
defineExpose({
    imgRef
});

</script>