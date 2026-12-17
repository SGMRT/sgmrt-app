import { runAfterInteractions } from "@/src/utils/runAfterInteractions"

describe("runAfterInteractions", () => {
  const originalRIC = global.requestIdleCallback
  const originalCIC = global.cancelIdleCallback

  afterEach(() => {
    global.requestIdleCallback = originalRIC
    global.cancelIdleCallback = originalCIC
    jest.useRealTimers()
  })

  it("requestIdleCallback이 있으면 빈 시간에 실행한다", () => {
    let idle: (() => void) | undefined
    global.requestIdleCallback = jest.fn((cb: () => void) => {
      idle = cb
      return 7
    }) as unknown as typeof requestIdleCallback
    const task = jest.fn()

    runAfterInteractions(task)
    expect(task).not.toHaveBeenCalled()

    idle?.()
    expect(task).toHaveBeenCalledTimes(1)
  })

  it("cancel하면 예약한 id로 cancelIdleCallback을 부른다", () => {
    global.requestIdleCallback = jest.fn(() => 7) as unknown as typeof requestIdleCallback
    global.cancelIdleCallback = jest.fn()

    runAfterInteractions(jest.fn()).cancel()

    expect(global.cancelIdleCallback).toHaveBeenCalledWith(7)
  })

  it("requestIdleCallback이 없으면 다음 틱에 실행하고, cancel하면 실행하지 않는다", () => {
    jest.useFakeTimers()
    // @ts-expect-error 없는 환경을 흉내 낸다
    global.requestIdleCallback = undefined
    const ran = jest.fn()
    const canceled = jest.fn()

    runAfterInteractions(ran)
    runAfterInteractions(canceled).cancel()
    jest.runAllTimers()

    expect(ran).toHaveBeenCalledTimes(1)
    expect(canceled).not.toHaveBeenCalled()
  })
})
