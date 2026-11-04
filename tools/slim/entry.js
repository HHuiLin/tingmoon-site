// 只挑页面用到的 Ant Design 组件，打包后挂在 window.antd 上（和原来整包的用法一样）
export {
  ConfigProvider, theme, Form, Segmented, InputNumber, Checkbox, Select, Input,
  Button, Card, Tag, Alert, Collapse, Popover, Timeline, Table, Space, Tabs, Skeleton, Modal,
} from "antd";

// 页面里 dayjs("17:30", "HH:mm") 这种按格式解析要靠插件；整包 antd 原来顺带注册了，精简版要自己补
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
import advancedFormat from "dayjs/plugin/advancedFormat";
import weekday from "dayjs/plugin/weekday";
import localeData from "dayjs/plugin/localeData";
import weekOfYear from "dayjs/plugin/weekOfYear";
import weekYear from "dayjs/plugin/weekYear";
[customParseFormat, advancedFormat, weekday, localeData, weekOfYear, weekYear].forEach((p) => dayjs.extend(p));
