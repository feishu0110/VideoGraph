// 用法: npx tsx scripts/test-storyboard.ts （依赖 server workspace 的 tsx）
import { splitStoryboard } from '../client/src/lib/storyboard';

let fail = 0;
function check(name: string, cond: boolean, detail = '') {
  if (!cond) fail++;
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`);
}

// 1. 用户实际表头：镜头号,内容,对白（字段内含逗号 → 双引号包裹）
const userCsv =
  '镜头号,内容,对白\n' +
  '1,"远景：清晨的东京天际线，薄雾笼罩。镜头缓慢推近新宿区一栋老旧公寓楼。","旁白（低沉, 男声）：""在那座城市里，每个人都在奔跑。"""\n' +
  '2,"中景：公寓楼前，一辆黑色轿车停下。穿深色西装的男人下车，抬头望向三楼窗户。",司机："佐藤先生，到了。"\n' +
  '3,"特写：三楼窗户。窗帘缝隙中，一双眼睛正注视着楼下的轿车。",无\n';
const s1 = splitStoryboard(userCsv, 'storyboard.csv');
check('csv 表头 镜头号/内容/对白 → 3 段', s1.length === 3, `${s1.length}`);
check('csv 标签带镜头号', s1[0]?.label === '镜头 1' && s1[2]?.label === '镜头 3', s1.map((s) => s.label).join('|'));
check('csv 正文含内容', s1[0]?.text.startsWith('远景：清晨的东京天际线') === true);
check('csv 对白单独成行', s1[1]?.text.includes('\n对白：司机："佐藤先生，到了。"') === true, JSON.stringify(s1[1]?.text));
check('csv 引号内逗号不切列', s1[0]?.text.includes('旁白（低沉, 男声）') === true);
check('csv "" 转义还原为引号', s1[0]?.text.includes('"在那座城市里，每个人都在奔跑。"') === true);
check('csv 「无」对白按原样保留', s1[2]?.text.endsWith('对白：无') === true);

// 2. 字段内换行 + CRLF + BOM
const multiline = '﻿镜头号,内容,对白\r\n1,"第一行\r\n第二行",台词A\r\n2,画面B,\r\n';
const s2 = splitStoryboard(multiline, 'x.csv');
check('csv 字段内换行保留', s2.length === 2 && s2[0].text.includes('第一行\n第二行'), JSON.stringify(s2[0]?.text));
check('csv 空对白不追加行', s2[1]?.text === '画面B', JSON.stringify(s2[1]?.text));

// 3. 无表头：按列序 镜头号,内容,对白
const s3 = splitStoryboard('1,全景：码头,船夫：开船了\n2,近景：缆绳,\n', 'x.csv');
check('csv 无表头按列序', s3.length === 2 && s3[0].label === '镜头 1' && s3[0].text === '全景：码头\n对白：船夫：开船了', JSON.stringify(s3));

// 4. 分号 / Tab 分隔
const s4 = splitStoryboard('镜头号;内容;对白\n1;画面A;台词A\n', 'x.csv');
check('csv 分号分隔', s4.length === 1 && s4[0].text === '画面A\n对白：台词A', JSON.stringify(s4));
const s5 = splitStoryboard('镜头号\t内容\t对白\n1\t画面A\t台词A\n', 'x.csv');
check('csv Tab 分隔', s5.length === 1 && s5[0].text === '画面A\n对白：台词A', JSON.stringify(s5));

// 5. 别名表头 + 额外列
const s6 = splitStoryboard('镜号,画面描述,台词,时长\n7,雨夜街头,你好,4s\n', 'x.csv');
check('csv 别名表头', s6.length === 1 && s6[0].label === '镜头 7', JSON.stringify(s6));
check('csv 额外列附正文', s6[0]?.text === '雨夜街头\n对白：你好\n时长：4s', JSON.stringify(s6[0]?.text));

// 6. 空行跳过 + 100 段上限
const many = '镜头号,内容\n' + Array.from({ length: 120 }, (_, i) => `${i + 1},画面${i + 1}`).join('\n') + '\n\n';
const s7 = splitStoryboard(many, 'x.csv');
check('csv 上限 100 段', s7.length === 100, `${s7.length}`);
check('csv 溢出合并进末段', s7[99]?.label === '分镜 100（含溢出）' && s7[99].text.includes('画面120') === true);

// 7. txt 散文含逗号 → 不误判为表格
const prose = '清晨, 城市醒来, 主角出门\n他走进雨里。\n';
const s8 = splitStoryboard(prose, 'script.txt');
check('txt 散文不误判表格', s8.length === 1 && s8[0].text === prose.trim(), JSON.stringify(s8));

// 8. txt 场景标记仍走纯文本分段
const s9 = splitStoryboard('【场景1】\n甲\n【场景2】\n乙\n【场景3】\n丙\n', 'script.txt');
check('txt 场景标记 3 段', s9.length === 3, `${s9.length}`);

// 9. txt 里带分镜表头 → 也按表格解析
const s10 = splitStoryboard('镜头号,内容,对白\n1,画面A,台词A\n', 'script.txt');
check('txt 含表头按表格', s10.length === 1 && s10[0].label === '镜头 1', JSON.stringify(s10));

// 10. 单列 csv → 回退纯文本
const s11 = splitStoryboard('只有一列的说明文字\n', 'x.csv');
check('csv 单列回退文本', s11.length === 1 && s11[0].text === '只有一列的说明文字', JSON.stringify(s11));

// 11. 空内容
const s12 = splitStoryboard('', 'x.csv');
check('空文件兜底 1 段', s12.length === 1, `${s12.length}`);

process.exit(fail ? 1 : 0);
