import { useAppStore } from '../store/useAppStore';

export function HelpDialog() {
  const open = useAppStore((s) => s.helpOpen);
  const setOpen = useAppStore((s) => s.setHelpOpen);
  if (!open) return null;

  const close = () => {
    localStorage.setItem('happywan-help-seen', '1');
    setOpen(false);
  };

  return (
    <div className="modal-overlay" onClick={close}>
      <div className="modal help-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span>使用帮助</span>
          <button className="node-delete" onClick={close}>×</button>
        </div>
        <div className="modal-body help-body">
          <div className="section-title">1. 连线：从圆点拖到圆点</div>
          <p>
            按住素材节点（文本 / 图片 / 音频 / 视频URL）<b>右侧的蓝色圆点</b>，
            拖到生成节点<b>左侧的圆点</b>上松开。拖节点本体只会移动节点，不会连线。
          </p>
          <p>拖动中允许连接的目标圆点会变<b className="help-green">绿色</b>；没变绿说明该连法不允许。</p>
          <p>
            <b>连错了怎么断开</b>：点一下连线选中它，按 <b>Delete</b> 或 <b>Backspace</b> 删除，
            也可以点连线中点出现的 <b>×</b> 按钮。想改接到别的节点：按住连线端点拖到新的圆点上松开，
            规则与新建连线相同，非法改接会提示且原连线保持不变。
          </p>

          <div className="section-title">2. 连线规则</div>
          <ul>
            <li>文本 / 图片 / 音频 / 视频URL → 生成节点：<b className="help-blue">蓝色实线</b>（素材，按连线顺序组装进请求）</li>
            <li>剧本根 → 分镜文本、生成 → 生成：<b className="help-gray">灰色虚线</b>（谱系，仅视觉关联）</li>
            <li>其余组合不允许，例如 图片 → 图片、生成 → 素材</li>
          </ul>

          <div className="section-title">3. 生成视频</div>
          <p>
            点生成节点的「生成视频」。图片节点可选角色：参考图 / 首帧 / 尾帧
            （首帧、尾帧不能与参考类素材混用，上游会报 InvalidParameter）。
            续写要引入新角色时，把「上一段尾帧」图片节点的角色改成「参考图」，
            与新角色图一起连入，任务类型选「参考生成」：人物一致，但不再是像素级续接。
            结果内联播放并自动归档到本地，24 小时后仍可播放、可续写。
          </p>

          <div className="section-title">4. 剧本导入与分支</div>
          <p>
            拖入 txt / csv 或点工具栏「导入剧本」：自动拆分成分镜思维导图。
            生成成功后可用「续写下一段 / 编辑 / 扩展」派生新节点：新节点组摆在当前节点右侧，
            并按节点实际大小整组避让，不会压住已有节点。
          </p>
          <p>
            <b>txt</b>：按「【场景X】/ 场景N / 第N场·幕·镜·段」标记分段；没有标记时按严格递增的
            「1. 2. 3.」编号分段；再没有就按空行分段；整篇无空行则作为一段。
          </p>
          <p>
            <b>csv</b>：表头识别 <b>镜头号 / 内容 / 对白</b>（也认 镜号、画面、画面描述、台词、旁白 等别名，
            以及 shot / content / dialogue）。每行一个分镜，正文为「内容」加一行「对白：…」；
            其余列按「列名：值」附在正文后。逗号、分号、Tab 分隔都支持，字段内含逗号或换行时用双引号包裹。
            无表头时按列序当作 镜头号, 内容, 对白。
          </p>

          <div className="section-title">5. API Key</div>
          <p>「设置 → API Key」粘贴并保存。服务端已有环境变量 DASHSCOPE_API_KEY 时可直接使用。</p>

          <div className="section-title">6. 整理、撤销与恢复</div>
          <p>
            「整理」把画布按左→右自动排版（剧本根 → 分镜 → 生成）。
            <b>Ctrl+Z</b> 撤销、<b>Ctrl+Shift+Z</b> 或 <b>Ctrl+Y</b> 重做，也可点工具栏「↶ 撤销 / ↷ 重做」，
            最多回退 50 步。加删节点、连线断线改接、拖动、整理、改文字与参数都可撤销；
            连续打字和一次拖动各算一步。文本框内的 Ctrl+Z 仍是文字撤销。
            「打开」「新建」是换画布，会清空历史。刷新页面后历史不保留。
          </p>
          <p>
            <b>任务进行中锁定</b>：生成节点在提交中 / 排队中 / 生成中不能删除、不能断线（× 变灰），
            参数也不可改；出结果或失败后自动解锁。撤销同样不会动这些节点。
            误删了已提交的节点，点工具栏<b>「恢复任务」</b>，从本机任务记录里挑回来，
            未出结果的继续轮询，已完成的直接播放本地归档。
          </p>
          <p>
            「保存」快捷键 Ctrl+S，「打开」快捷键 Ctrl+O，文件扩展名为 <b>.videograph</b>，
            旧的 .cinegraph / .json 画布文件同样可以打开。只有第一次保存要选文件，之后一直覆盖同一个文件，
            <b>刷新页面也记得</b>；刷新后浏览器可能弹「允许编辑文件」，点允许即可。
            浏览器不支持文件保存时自动改为下载。
          </p>
          <p>
            想换个文件存：点「保存」右边的 <b>▾</b> → <b>另存为…</b>（Ctrl+Shift+S），
            新文件成为之后的保存目标。菜单里和「保存」按钮的悬停提示都会显示当前文件名。
          </p>
          <p>
            「新建」清空画布开始新作品，同时忘掉当前保存目标：下次 Ctrl+S 会重新选文件，不会覆盖上一份画布。
            只有存在未保存的改动时才弹确认；刚保存或刚打开的画布直接新建。
          </p>
        </div>
        <div className="modal-foot">
          <button className="generate-btn" onClick={close}>知道了</button>
        </div>
      </div>
    </div>
  );
}
