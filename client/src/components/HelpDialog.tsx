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

          <div className="section-title">2. 连线规则</div>
          <ul>
            <li>文本 / 图片 / 音频 / 视频URL → 生成节点：<b className="help-blue">蓝色实线</b>（素材，按连线顺序组装进请求）</li>
            <li>剧本根 → 分镜文本、生成 → 生成：<b className="help-gray">灰色虚线</b>（谱系，仅视觉关联）</li>
            <li>其余组合不允许，例如 图片 → 图片、生成 → 素材</li>
          </ul>

          <div className="section-title">3. 生成视频</div>
          <p>
            点生成节点的「生成视频」。图片节点可选角色：参考图 / 首帧 / 尾帧
            （首帧、尾帧不能与参考类素材混用）。结果内联播放并自动归档到本地，24 小时后仍可播放、可续写。
          </p>

          <div className="section-title">4. 剧本导入与分支</div>
          <p>
            拖入 txt 或点工具栏「导入 TXT」：自动拆分成分镜思维导图。
            生成成功后可用「续写下一段 / 编辑 / 扩展」派生新节点。
          </p>

          <div className="section-title">5. API Key</div>
          <p>「设置 → API Key」粘贴并保存。服务端已有环境变量 DASHSCOPE_API_KEY 时可直接使用。</p>

          <div className="section-title">6. 整理与保存</div>
          <p>
            「整理」把画布按左→右自动排版（剧本根 → 分镜 → 生成），Ctrl+Z 可撤销一次。
            整理后若手动拖动过节点，撤销即失效。
          </p>
          <p>
            「保存」快捷键 Ctrl+S，「打开」快捷键 Ctrl+O，文件扩展名为 <b>.cinegraph</b>，
            旧的 .json 画布文件同样可以打开。保存会覆盖同一个文件；浏览器不支持文件保存时自动改为下载。
          </p>
        </div>
        <div className="modal-foot">
          <button className="generate-btn" onClick={close}>知道了</button>
        </div>
      </div>
    </div>
  );
}
