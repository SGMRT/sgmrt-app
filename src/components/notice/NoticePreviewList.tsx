import { Notice } from "@/src/apis";
import { FlashList, FlashListRef } from "@shopify/flash-list";
import { useRouter } from "expo-router";
import { useTabBarHeight } from "@/src/components/ui";
import { forwardRef } from "react";
import type { NativeScrollEvent, NativeSyntheticEvent } from "react-native";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { Typography } from "@/src/components/ui";
import { NoticePreviewItem } from "./ui/NoticePreviewItem";
import { spacing } from "@/src/design-system/tokens/spacing";
import { darkTheme } from "@/src/design-system/themes/dark";

type Props = {
    data: Notice[];
    onEndReached?: () => void;
    isFetchingNextPage?: boolean;
    onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
    scrollEventThrottle?: number;
};

export const NoticePreviewList = forwardRef<FlashListRef<Notice>, Props>(
    (
        {
            data,
            onEndReached,
            isFetchingNextPage,
            onScroll,
            scrollEventThrottle,
        },
        ref
    ) => {
        const router = useRouter();
        const tabBarHeight = useTabBarHeight();
        return (
            <FlashList
                ref={ref}
                data={data}
                onScroll={onScroll}
                scrollEventThrottle={scrollEventThrottle}
                keyExtractor={(item) => String(item.id)}
                /* 내용은 알약 밑으로 흘러가고, 끝까지 읽을 수 있도록
                   스크롤하는 쪽이 제 아래 여백으로 그만큼을 더 갖는다.
                   바깥 여백으로 비우면 알약 뒤에 화면 바닥색이 띠로
                   깔린다. 까닭은 `useTabBarHeight` 에 적어 두었다. */
                contentContainerStyle={[
                    styles.contentContainer,
                    // 원래 갖던 아래 여백에 탭 바 몫을 더한다
                    { paddingBottom: tabBarHeight + spacing[20] },
                ]}
                // 카드끼리 쌓일 때의 간격은 화면마다 같다
                ItemSeparatorComponent={() => (
                    <View style={{ height: spacing[12] }} />
                )}
                onEndReached={onEndReached}
                onEndReachedThreshold={0.6}
                renderItem={({ item }) => (
                    <NoticePreviewItem
                        title={item.title}
                        content={item.content}
                        date={new Date(item.startAt)}
                        onPress={() => {
                            router.push(`/profile/notice/${item.id}`);
                        }}
                    />
                )}
                ListEmptyComponent={
                    <View style={{ alignItems: "center", paddingVertical: 20 }}>
                        <Typography variant="body1" color="gray40">
                            아직 공지사항이 없어요
                        </Typography>
                    </View>
                }
                ListFooterComponent={
                    isFetchingNextPage ? (
                        <View style={{ paddingVertical: 16 }}>
                            <ActivityIndicator
                                size="large"
                                color={darkTheme.primary}
                            />
                        </View>
                    ) : null
                }
            />
        );
    }
);

NoticePreviewList.displayName = "NoticePreviewList";

const styles = StyleSheet.create({
    contentContainer: {
        paddingVertical: spacing[20],
        paddingHorizontal: spacing[16],
    },
});
