import type { Activity } from "../types";

// Collections made by RootMap: ready-made lists parents browse (Discover › Collections, and their own page at
// `#/collection/<id>`). Parents don't create them; they can save one (My Week › Saved › My collections).
//
// Membership is a rule, not a list, so a new activity (or music activity) joins every collection it fits
// automatically. A collection with fewer than 3 activities is hidden (lib/collections.ts).
//
// Add a collection: append it here with a stable `id` (saved collections are stored by id: never change one) and
// English and Chinese text. `months` (1–12) limits it to part of the year.
export type Collection = {
  id: string;
  title: string;
  // One line, plain parent language.
  subtitle: string;
  zh: { title: string; subtitle: string };
  match: (a: Activity) => boolean;
  months?: number[];
};

const at = (a: Activity, setting: NonNullable<Activity["settings"]>[number]) => !!a.settings?.includes(setting);
const words = (text: string) => text.toLowerCase().split(/\s+/);

export const collections: Collection[] = [
  {
    id: "after-work",
    title: "After Work, 15 Minutes",
    subtitle: "Short, calm, done before dinner.",
    zh: { title: "下班后15分钟", subtitle: "短短一会儿，晚饭前就能做完。" },
    match: a => a.minutes <= 15 && at(a, "home"),
  },
  {
    id: "nothing-to-buy",
    title: "Nothing to Buy",
    subtitle: "Nothing at all, or things you already have.",
    zh: { title: "不用买任何东西", subtitle: "什么都不用准备，或者用家里现成的东西。" },
    match: a => a.materialType === "none" || a.materialType === "everyday",
  },
  {
    id: "rainy-day",
    title: "Rainy Day at Home",
    subtitle: "For the days you can't go out.",
    zh: { title: "雨天在家", subtitle: "出不了门的日子，在家也能玩得开心。" },
    match: a => at(a, "home") && a.category !== "nature-culture",
  },
  {
    id: "waiting-for-food",
    title: "Waiting for Food",
    subtitle: "Quiet things to do at the table.",
    zh: { title: "餐厅等菜", subtitle: "坐在餐桌边，安安静静就能玩。" },
    match: a => at(a, "restaurant"),
  },
  {
    id: "calm-and-focused",
    title: "Calm and Focused",
    subtitle: "Slow, absorbing, ten minutes or less.",
    zh: { title: "让娃安静下来的", subtitle: "慢下来、玩进去，十分钟以内。" },
    match: a => (a.domains.includes("Concentration") || a.domains.includes("Self-Regulation")) && a.minutes <= 10,
  },
  {
    id: "motor-skills",
    title: "Motor Skills",
    subtitle: "Busy hands, strong bodies.",
    zh: { title: "动作发展", subtitle: "忙碌的小手，强壮的身体。" },
    match: a => a.domains.some(d => d.includes("Motor")),
  },
  {
    id: "at-the-park",
    title: "At the Park",
    subtitle: "Things to bring or try on a park day.",
    zh: { title: "公园时光", subtitle: "去公园时可以带上或试试的活动。" },
    match: a => at(a, "park"),
  },
  {
    id: "on-the-go",
    title: "On the Go",
    subtitle: "For the plane, the train, and everywhere between.",
    zh: { title: "出行路上", subtitle: "飞机上、火车上，还有路上的每一段时间。" },
    match: a => at(a, "airplane") || at(a, "train"),
  },
  {
    id: "weekend-projects",
    title: "Weekend Projects",
    subtitle: "Longer activities, for when there's time to enjoy them.",
    zh: { title: "周末慢慢玩", subtitle: "时间比较充裕时，可以慢慢玩的活动。" },
    match: a => a.minutes >= 15,
  },
  {
    id: "food-prep-simple",
    title: "Food Prep: Quick and Simple",
    subtitle: "A few materials, done in no time.",
    zh: { title: "简单厨房活动", subtitle: "材料不多，很快就能完成。" },
    match: a => a.topic === "Food Preparation" && a.materials.length <= 4,
  },
  {
    id: "food-prep-involved",
    title: "Food Prep: More Involved",
    subtitle: "A few more steps, just as rewarding.",
    zh: { title: "进阶厨房活动", subtitle: "步骤多一些，同样很有成就感。" },
    match: a => a.topic === "Food Preparation" && a.materials.length >= 5,
  },
  {
    id: "autumn",
    title: "Autumn",
    subtitle: "Leaves, pumpkins and harvest days.",
    zh: { title: "秋天限定", subtitle: "落叶、南瓜和丰收的日子。" },
    match: a => a.topic === "Seasons" || words(a.keywords).some(w => w === "fall" || w === "autumn"),
    months: [9, 10, 11],
  },
];
