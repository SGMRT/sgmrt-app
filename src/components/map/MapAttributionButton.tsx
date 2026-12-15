import { InfoIcon } from "@/assets/svgs/svgs";
import { darkTheme } from "@/src/design-system/themes/dark";
import { spacing } from "@/src/design-system/tokens/spacing";
import { Alert, Linking, Pressable, View, ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/**
 * 지도 저작권 안내를 여는 단추.
 *
 * Mapbox 가 제 손으로 그리던 (i) 를 끄고 우리가 대신 둔 것이다.
 * 그 단추는 시스템 파랑(#0088FF)으로 고정돼 있어 어두운 지도 위에서
 * 가장 밝은 점이 됐다. 정작 눌러야 할 "러닝 시작" 보다 먼저 눈에 들어왔고,
 * rnmapbox 는 색을 바꿀 길을 내주지 않는다
 * (tintColor 는 타입 선언만 있고 iOS 구현이 없다).
 *
 * 끄기만 해서는 안 된다. Mapbox 약관은 저작권 표기와
 * 사용 정보 수집 안내를 앱 어딘가에서 닿을 수 있게 두기를 요구한다.
 * 그래서 같은 일을 하는 단추를 우리 색으로 다시 만든다.
 */
const MAPBOX_URL = "https://www.mapbox.com/about/maps/";
const OSM_URL = "https://www.openstreetmap.org/about/";
const IMPROVE_URL = "https://apps.mapbox.com/feedback/";
const TELEMETRY_URL = "https://www.mapbox.com/telemetry/";

/**
 * 자리는 Mapbox 로고와 같은 기준으로 받는다.
 *
 * Mapbox 가 그리는 로고와 (i) 는 세이프에어리어 안쪽을 기준으로 앉는데,
 * 우리 뷰의 absolute 는 뷰 바닥이 기준이라 홈 인디케이터 높이(34)만큼
 * 아래로 밀린다. 부르는 쪽이 로고와 같은 값을 적고도 높이가 어긋났다.
 * 그 몫을 여기서 더해, 부르는 쪽은 logoPosition 과 같은 수를 쓰면 된다.
 */
export const MapAttributionButton = ({
    position,
}: {
    position?: { bottom?: number; left?: number; right?: number; top?: number };
}) => {
    const insets = useSafeAreaInsets();
    const placement: ViewStyle = {
        position: "absolute",
        ...(position?.left !== undefined && { left: position.left }),
        ...(position?.right !== undefined && { right: position.right }),
        ...(position?.top !== undefined && { top: position.top + insets.top }),
        ...(position?.bottom !== undefined && {
            bottom: position.bottom + insets.bottom,
        }),
    };
    const onPress = () => {
        Alert.alert(
            "지도 정보",
            "이 지도는 Mapbox 와 OpenStreetMap 의 자료로 그려집니다.",
            [
                { text: "© Mapbox", onPress: () => Linking.openURL(MAPBOX_URL) },
                {
                    text: "© OpenStreetMap",
                    onPress: () => Linking.openURL(OSM_URL),
                },
                {
                    text: "지도 오류 알리기",
                    onPress: () => Linking.openURL(IMPROVE_URL),
                },
                {
                    text: "사용 정보 수집 안내",
                    onPress: () => Linking.openURL(TELEMETRY_URL),
                },
                { text: "닫기", style: "cancel" },
            ]
        );
    };

    return (
        <Pressable
            onPress={onPress}
            // 면이 12 뿐이라 손가락이 닿는 자리를 따로 넓힌다
            hitSlop={spacing[16]}
            style={placement}
            accessibilityRole="button"
            accessibilityLabel="지도 저작권 정보"
        >
            {/* 보일 만큼만 남긴다.
                약관이 요구하는 것은 "닿을 수 있을 것" 이지 "눈에 띌 것" 이 아니다.
                색을 더 내리면 사다리 밖 값이 늘어나므로 투명도로 낮춘다.
                면이 12 뿐이라 누를 자리는 위 hitSlop 이 44 로 지킨다. */}
            <View style={{ opacity: 0.35 }}>
                <InfoIcon color={darkTheme.ui05} width={12} height={12} />
            </View>
        </Pressable>
    );
};
