export const CHENLONG = 4
export const names = [
  '子鼠',
  '丑牛',
  '寅虎',
  '卯兔',
  '辰龙',
  '巳蛇',
  '午马',
  '未羊',
  '申猴',
  '酉鸡',
  '戌狗',
  '亥猪',
]
export const label = (p) => p.name + '（' + names[p.id] + '）'
export const rateLabel = (rate) => (rate === null ? '自然发牌（约 74.4%）' : rate + '%')
export const SYSTEM = 'system'
