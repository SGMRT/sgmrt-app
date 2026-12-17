let finishedRunningId: number | null = null;

/**
 * 러닝 기록을 저장했을 때 저장된 기록의 id 로 부른다. 이어서 뜨는 그 기록의
 * 결과 화면이 권한을 묻는다(askPermissionsAfterRun).
 *
 * 기록 목록에서 지난 결과를 열 때는 묻지 않도록 저장한 기록에만 표시한다.
 * 결과 화면을 1초 안에 나가 표시가 남아도, 다른 기록의 결과에서는 쓰이지 않는다.
 * 저장 흐름이 알림·광고 SDK 를 불러오지 않도록 표시만 따로 둔다.
 */
export function markRunFinished(runningId: number): void {
    finishedRunningId = runningId;
}

/** 이 기록에 표시가 있으면 지우고 true 를 돌려준다 */
export function takeRunFinished(runningId: number): boolean {
    if (finishedRunningId === null || finishedRunningId !== runningId) {
        return false;
    }
    finishedRunningId = null;
    return true;
}
