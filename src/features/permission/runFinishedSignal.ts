let runJustFinished = false;

/**
 * 러닝 기록을 저장했을 때 부른다. 이어서 뜨는 결과 화면이 권한을 묻는다
 * (askPermissionsAfterRun).
 *
 * 기록 목록에서 지난 결과를 열 때는 묻지 않도록, 저장한 직후에만 표시한다.
 * 저장 흐름이 알림·광고 SDK 를 불러오지 않도록 표시만 따로 둔다.
 */
export function markRunFinished(): void {
    runJustFinished = true;
}

/** 표시가 있으면 지우고 true 를 돌려준다 */
export function takeRunFinished(): boolean {
    const finished = runJustFinished;
    runJustFinished = false;
    return finished;
}
