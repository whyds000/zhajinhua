// Only these file names may be requested or broadcast by the online table.
const extensions = {
  番茄大灌篮: '.WAV',
  全体起立: '.WAV',
  伞兵一号: '.WAV',
  番茄连招: '.mp3',
  你干嘛哎哟: '.mp3',
  单走一个6: '.mp3',
  陈刀仔: '.mp3',
  给阿姨倒一杯卡布奇诺: '.mp3',
  得得得得得得得得得得得: '.mp3',
}
export const clips = Object.keys(extensions)
export const clipPath = (name) => '/音频/' + name + extensions[name]
