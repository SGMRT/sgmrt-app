import { TabBar } from "@/src/components/ui";
import { useTabBarState } from "@/src/store/tabBar";
import { Tabs } from "expo-router";
import { View } from "react-native";

/**
 * 탭 바는 여기서 한 번만 그린다.
 *
 * 화면마다 그리던 때는 공지사항처럼 안쪽 화면으로 들어가면 탭 바까지
 * 그 화면에 실려 옆으로 밀려 들어왔다. 탭 묶음 바깥에 두면 화면만
 * 넘어가고 탭 바는 제자리에 머문다.
 */
export default function TabLayout() {
    const hidden = useTabBarState((s) => s.hidden);
    return (
        <View style={{ flex: 1 }}>
            <Tabs
                backBehavior="history"
                tabBar={() => null}
                screenOptions={{
                    headerShown: false,
                }}
            >
                <Tabs.Screen name="stats" />
                <Tabs.Screen name="home" />
                <Tabs.Screen name="profile" />
            </Tabs>
            {!hidden && <TabBar />}
        </View>
    );
}
