// Ghost Runner Design System - 시간대의 빛이 깔린 면
//
// 번지는 일 자체는 `BloomSurface` 가 한다. 여기서 정하는 것은 어느 색으로
// 얼마나 고일지뿐이다. 목표 카드도 같은 번짐을 쓰되 색이 Primary 로
// 고정이라, 번짐을 둘로 나눠 두면 한쪽만 고쳐지는 일이 생기지 않는다.

import { timeOfDayBloom, type TimeOfDay } from "../tokens/timeOfDay";
import { BloomSurface } from "./BloomSurface";

interface TimeOfDaySurfaceProps {
    timeOfDay: TimeOfDay;
}

/**
 * 카드 위에 깔리는 시간대의 빛.
 *
 * 면을 바꾸지 않는다. 카드의 바탕은 그대로 `ui01` 이고 그 위에 빛 한 겹과
 * 반대쪽 그늘 한 겹만 얹는다. 그래서 이 조각을 빼도 카드는 멀쩡하다.
 */
export function TimeOfDaySurface({ timeOfDay }: TimeOfDaySurfaceProps) {
    const bloom = timeOfDayBloom[timeOfDay];
    return (
        <BloomSurface
            color={bloom.color}
            peak={bloom.stops[0].opacity}
            mid={bloom.stops[1].opacity}
        />
    );
}
