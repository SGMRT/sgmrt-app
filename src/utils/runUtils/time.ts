/**
 * 시간 관련 유틸리티 함수
 */

type TimeFormat = "HH:MM:SS" | "MM:SS" | "HH:MM:SS_IF_HH_EXISTS"

/**
 * 초 단위 시간을 포맷팅된 문자열로 변환
 * @param runTime 초 단위 시간
 * @param format 출력 포맷 (기본: HH:MM:SS_IF_HH_EXISTS)
 */
export function getRunTime(
  runTime: number,
  format: TimeFormat = "HH:MM:SS_IF_HH_EXISTS"
): string {
  let isNegative = false
  if (runTime < 0) {
    isNegative = true
    runTime = -runTime
  }

  const hours = Math.floor(runTime / 3600)
  const minutes = Math.floor((runTime % 3600) / 60)
  const seconds = Math.floor(runTime % 60)

  const prefix = isNegative ? "-" : ""

  if (
    format === "HH:MM:SS" ||
    (format === "HH:MM:SS_IF_HH_EXISTS" && hours > 0)
  ) {
    return `${prefix}${hours.toString().padStart(2, "0")}:${minutes
      .toString()
      .padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`
  }

  const totalMinutes = hours * 60 + minutes
  return `${prefix}${totalMinutes.toString().padStart(2, "0")}:${seconds
    .toString()
    .padStart(2, "0")}`
}

/**
 * 타임스탬프를 YYYY.MM.DD 형식으로 변환
 * @param date 타임스탬프 (밀리초)
 */
export function getDate(date: number): string {
  return new Date(date)
    .toLocaleDateString("ko-KR", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
    .slice(0, 12)
    .split(". ")
    .join(".")
}

/**
 * 하루를 다섯으로 나눈 구간.
 *
 * 러닝 이름의 "아침"·"저녁" 과, 결과 화면 첫 카드에 까는 빛이 모두 이것을
 * 따른다. 두 곳이 따로 나누면 제목은 "아침" 인데 색은 오후인 카드가 나온다.
 */
export type TimeOfDay = "dawn" | "morning" | "afternoon" | "evening" | "night"

const TIME_OF_DAY_LABEL: Record<TimeOfDay, string> = {
  dawn: "새벽",
  morning: "아침",
  afternoon: "오후",
  evening: "저녁",
  night: "야간",
}

/**
 * 타임스탬프가 하루의 어느 때인지.
 * @param date 타임스탬프 (밀리초)
 */
export function getTimeOfDay(date: number): TimeOfDay {
  const hour = new Date(date).getHours()

  if (hour < 6) return "dawn"
  if (hour < 12) return "morning"
  if (hour < 17) return "afternoon"
  if (hour < 21) return "evening"
  return "night"
}

/**
 * 타임스탬프로부터 러닝 이름 생성 (요일 + 시간대 + 러닝)
 * @param date 타임스탬프 (밀리초)
 */
export function getRunName(date: number): string {
  const dateObj = new Date(date)

  const day = dateObj.toLocaleDateString("ko-KR", {
    weekday: "long",
  })

  return `${day} ${TIME_OF_DAY_LABEL[getTimeOfDay(date)]} 러닝`
}
