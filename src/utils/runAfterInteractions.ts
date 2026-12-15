/**
 * 지금 하고 있는 일(렌더·애니메이션)이 끝난 뒤 빈 시간에 task를 실행한다.
 *
 * React Native 0.88에서 InteractionManager.runAfterInteractions가 없어져
 * 그 자리를 대신한다. requestIdleCallback이 없는 환경(테스트 등)에서는
 * 다음 틱으로 미룬다.
 */
export function runAfterInteractions(task: () => unknown): {
    cancel: () => void;
} {
    if (typeof requestIdleCallback === "function") {
        const id = requestIdleCallback(() => {
            void task();
        });
        return { cancel: () => cancelIdleCallback(id) };
    }
    const timer = setTimeout(() => {
        void task();
    }, 0);
    return { cancel: () => clearTimeout(timer) };
}
