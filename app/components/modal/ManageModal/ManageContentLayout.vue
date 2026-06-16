<template>
    <div class="manage-content-layout">
        <div v-if="$slots.header" class="manage-content-layout-header">
            <slot name="header"></slot>
        </div>
        <div class="manage-content-layout-container">
            <slot></slot>
        </div>
        <div v-if="$slots.footer" class="manage-content-layout-footer">
            <slot name="footer"></slot>
        </div>
    </div>
</template>
<style lang="scss" scoped>
.manage-content-layout {
    display: flex;
    flex-direction: column;
    height: 100%;
}
.manage-content-layout-header {
    flex: 0 0 auto;
}
.manage-content-layout-container {
    flex: 1 1 auto;
    overflow: auto;
}
.manage-content-layout-footer {
    flex: 0 0 auto;
}
</style>