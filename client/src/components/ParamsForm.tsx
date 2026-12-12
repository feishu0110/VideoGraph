import type { GenParams, RefTaskType } from '../../../shared/types';

interface Props {
  params: GenParams;
  onChange: (patch: Partial<GenParams>) => void;
  disabled?: boolean;
}

const TASK_TYPES: { value: RefTaskType; label: string }[] = [
  { value: 'auto', label: '自动' },
  { value: 'reference', label: '参考生成' },
  { value: 'edit', label: '视频编辑' },
  { value: 'extend', label: '视频扩展' },
];

/** 生成参数表单：生成节点与设置对话框共用。edit/extend 锁定 ratio=adaptive、duration=-1。 */
export function ParamsForm({ params, onChange, disabled }: Props) {
  const locked = params.reference_task_type === 'edit' || params.reference_task_type === 'extend';
  const smartDuration = params.duration === -1;

  return (
    <div className="params-form nodrag nowheel">
      <label className="pf-field">
        <span>模型</span>
        <select
          value={params.model}
          disabled={disabled}
          onChange={(e) => onChange({ model: e.target.value as GenParams['model'] })}
        >
          <option value="happywan-prime">happywan-prime</option>
          <option value="happywan">happywan</option>
        </select>
      </label>
      <label className="pf-field">
        <span>任务类型</span>
        <select
          value={params.reference_task_type}
          disabled={disabled}
          onChange={(e) => {
            const v = e.target.value as RefTaskType;
            onChange(
              v === 'edit' || v === 'extend'
                ? { reference_task_type: v, ratio: 'adaptive', duration: -1 }
                : { reference_task_type: v },
            );
          }}
        >
          {TASK_TYPES.map((t) => (
            <option key={t.value} value={t.value}>{t.label}</option>
          ))}
        </select>
      </label>
      <label className="pf-field">
        <span>分辨率</span>
        <select
          value={params.resolution}
          disabled={disabled}
          onChange={(e) => onChange({ resolution: e.target.value as GenParams['resolution'] })}
        >
          <option value="1080P">1080P</option>
          <option value="720P">720P</option>
          <option value="480P">480P</option>
        </select>
      </label>
      <label className="pf-field">
        <span>宽高比{locked ? '（锁定）' : ''}</span>
        <select
          value={params.ratio}
          disabled={disabled || locked}
          onChange={(e) => onChange({ ratio: e.target.value as GenParams['ratio'] })}
        >
          <option value="adaptive">adaptive 自适应</option>
          <option value="16:9">16:9</option>
          <option value="9:16">9:16</option>
          <option value="21:9">21:9</option>
          <option value="4:3">4:3</option>
          <option value="3:4">3:4</option>
          <option value="1:1">1:1</option>
        </select>
      </label>
      <div className="pf-field pf-duration">
        <span>时长{locked ? '（锁定）' : ''}</span>
        <div className="pf-duration-row">
          <label className="pf-check">
            <input
              type="checkbox"
              checked={smartDuration}
              disabled={disabled || locked}
              onChange={(e) => onChange({ duration: e.target.checked ? -1 : 5 })}
            />
            智能
          </label>
          <input
            type="number"
            min={2}
            max={45}
            step={1}
            value={smartDuration ? '' : params.duration}
            placeholder="2–45s"
            disabled={disabled || locked || smartDuration}
            onChange={(e) => {
              const v = parseInt(e.target.value, 10);
              if (Number.isFinite(v)) onChange({ duration: v });
            }}
          />
        </div>
      </div>
      <label className="pf-field">
        <span>格式</span>
        <select
          value={params.output_format}
          disabled={disabled}
          onChange={(e) => onChange({ output_format: e.target.value as GenParams['output_format'] })}
        >
          <option value="mp4">mp4</option>
          <option value="mov">mov</option>
        </select>
      </label>
      <div className="pf-checks">
        <label className="pf-check">
          <input
            type="checkbox"
            checked={params.audio}
            disabled={disabled}
            onChange={(e) => onChange({ audio: e.target.checked })}
          />
          生成音频
        </label>
        <label className="pf-check" title="返回视频尾帧，可用于「续写下一段」">
          <input
            type="checkbox"
            checked={params.return_last_frame}
            disabled={disabled}
            onChange={(e) => onChange({ return_last_frame: e.target.checked })}
          />
          返回尾帧
        </label>
        <label className="pf-check">
          <input
            type="checkbox"
            checked={params.watermark}
            disabled={disabled}
            onChange={(e) => onChange({ watermark: e.target.checked })}
          />
          水印
        </label>
      </div>
    </div>
  );
}
