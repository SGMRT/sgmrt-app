export const formatDate = (date: Date) => {
    return date
        .toLocaleDateString("ko-KR", {
            year: "2-digit",
            month: "2-digit",
            day: "2-digit",
        })
        .slice(0, 10)
        .split(".")
        .map((item) => item.trim())
        .join(".");
};

export const startOfDay = (date: Date) => {
    const x = new Date(date);
    x.setHours(0, 0, 0, 0);
    return x;
};

export const endOfDay = (date: Date) => {
    const x = new Date(date);
    x.setHours(23, 59, 59, 999);
    return x;
};

/**
 * 그 날이 든 주의 첫날(월요일) 0시.
 *
 * 일요일이 아니라 월요일에서 끊는다. 한국에서 "이번 주" 는 월요일에
 * 시작하고, 주말에 몰아 달리는 사람에게 일요일 시작은 목표가 토요일에
 * 리셋되는 꼴이 된다.
 *
 * `getDay()` 는 일요일이 0 이라 그대로 빼면 일요일에 한 주를 앞질러 간다.
 * 일요일만 6 을 빼서 지난 월요일로 보낸다.
 */
export const startOfWeek = (date: Date) => {
    const x = startOfDay(date);
    const day = x.getDay();
    x.setDate(x.getDate() - (day === 0 ? 6 : day - 1));
    return x;
};

/** 그 날이 든 주의 마지막 날(일요일) 끝. */
export const endOfWeek = (date: Date) => {
    const x = startOfWeek(date);
    x.setDate(x.getDate() + 6);
    return endOfDay(x);
};
