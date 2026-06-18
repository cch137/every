# every — Design

牆鐘對齊（wall-clock-aligned）的循環排程器。發佈到 npm，供 Node、Deno
(`npm:@cch137/every`) 與 edge 專案使用。核心動詞就是 `every`。

## 動機

- raven monorepo 內 kairos 與 ticks 各自有一份幾乎相同的「clock / ticker」：對齊到
  秒/分/時的事件、`wrapListener`(mode/preventOverlap/onError)、對齊 loop 與 latency
  偵測。重複維護、且綁死在各自 repo，獨立專案無法共用。
- 把它抽成一個零依賴、設計乾淨的套件，讓兩邊（及未來專案）共用一份來源。
- `setInterval` 不夠用的點：它從「註冊當下」起算，會累積 drift，也無法對齊牆鐘邊界
  （例如「每 5 分鐘」要落在 :00/:05/:10 而非註冊後 5 分鐘）。

## 設計原則

1. **零執行期依賴**。只用 Web 標準 `setTimeout`/`clearTimeout`/`Date`，天然支援
   Node、Deno 與 edge。供應鏈面積為零。
2. **工廠優先**：`createClock()` 回傳實例（閉包私有狀態、無 `this`/`new` 陷阱、對外
   只暴露 `Clock` interface）。預設單例 + 綁定的自由函式 `every`/`everySecond`… 供
   便利使用。與同作者的 `cardan`（`createCardan()`）風格一致。
3. **一個通用方法 + 少量語法糖**：`every(interval, handler, options)` 為核心，
   `interval` 接 duration 字串/毫秒/物件；`everySecond/Minute/Hour/Day` 只是常用
   單位的薄包裝。不為每個新間隔擴張 API。
4. **依賴注入而非硬綁**：latency 不寫死 logger，而是 `onLatency(info)` callback——
   消費者自行決定寫 log 或接 circuit breaker。
5. **簡單、可預測**：行為（對齊、補觸發、錯誤隔離）明確定義並文件化，不藏魔法。

## API

```ts
createClock(options?: ClockOptions): Clock

interface Clock {
  every(interval, handler, options?): Unsubscribe
  everySecond / everyMinute / everyHour / everyDay (handler, options?): Unsubscribe
  onTick(handler, options?): Unsubscribe
  start(): void
  stop(): void
  readonly size: number
}
```

- `interval`: `number`(ms) | `"500ms"|"30s"|"5m"|"2h"|"1d"|"1h30m"` | `{ days, hours, minutes, seconds, ms }`
- `handler(tick)`: `tick = { t, delta, seq }`，不需要可忽略。
- `onTick(handler, options?)`: 固定節拍心跳，每秒 `tps` 次。就是 `every(1000/tps ms)`
  的語法糖，與其他 helper 共用同一組 handler/options，調用統一。次秒級精度與牆鐘對齊、
  coalesce 等性質與一般訂閱完全相同。
- `EveryOptions`: `mode`(Sync/MicroTask/MacroTask)、`preventOverlap`、`onError`、`align`。
- `ClockOptions`: `tps`(預設 1，`onTick` 心跳步長＝`1000/tps`ms)、`onLatency`、`latencyThreshold`(預設 1500ms)、`autoStart`(預設 true)。

頂層 `every`/`everySecond`/`…`/`start`/`stop` 綁定到一個預設單例。

## 引擎：睡到下一個邊界

單一 timer，永遠睡到「所有訂閱中最近的下一個邊界」，醒來觸發到期者、重算下一刻：

- **無每秒輪詢**：只有 hourly 訂閱時就不會每秒醒一次。
- **drift 自我修正**：每次從 `Date.now()` 重算延遲，不累積偏差。
- **wall 對齊**：邊界 = `floor(now / interval) * interval + interval`（epoch 倍數）。
  因此對齊到 UTC；`"1d"` 落在 UTC 午夜。
- **relative 對齊**：`align:"relative"` 時邊界 = 上次觸發 + interval（等同 setInterval）。
- **補觸發（coalesce）**：loop 被延遲（睡眠/事件迴圈阻塞）跨過多個邊界時，每個訂閱
  只觸發一次並重錨到 `now` 之後的下一個邊界，不重播錯過的邊界。
- **latency**：每次醒來若 `now - 排定邊界 > latencyThreshold`，呼叫一次 `onLatency`。

`setTimeout` 在 Node 的最大延遲約 24.8 天（2³¹−1 ms），涵蓋到 `1d` 綽綽有餘。

## 錯誤隔離

每個 handler 由 `wrapHandler` 包裹：

- `onError` 存在 → 交給它；否則 Sync 模式 rethrow、非同步模式以 microtask 拋出為
  unhandled，**但都不會中斷排程 loop**。一個壞掉的訂閱不會拖垮整個 clock。
- `preventOverlap`：上一個 async 觸發還在跑時，跳過這次。

## 生命週期

- `autoStart`(預設)：timer 跟著訂閱數走——第一個訂閱啟動、最後一個離開停止。閒置的
  clock 不持有 timer，import 它不會讓行程一直存活。
- `autoStart:false`：需手動 `start()`；`stop()` 暫停但保留訂閱，`start()` 後恢復。

## Goals

- 牆鐘對齊的循環排程，任意間隔（含次秒級）。
- 可選的 tick payload（`t`/`delta`/`seq`）。
- 可插拔的 latency 觀測；錯誤隔離；overlap 防護；三種 dispatch 模式。
- 零依賴，跑在 Node ≥ 20 / Deno / edge。

## Non-goals

- **不是 cron**：不解析 cron 表達式、不支援「每月 1 號 09:30」這類日曆排程。
- **不做時區日曆**：v1 只對齊 UTC/epoch 邊界；本地午夜等時區感知排程不在範圍內
  （未來可加 `timeZone` 選項）。
- **不做持久化/跨行程**：純行程內排程，重啟不還原。
- **不做任務佇列/重試/併發控制**：那是消費者的責任。
