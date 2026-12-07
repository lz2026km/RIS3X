/**
 * G005 放射RIS系统 - 检查号 (Accession Number) 编号策略
 * 格式: {MODALITY}{YYYY}{SEQ:5}{CHECK}
 *   MODALITY: 模态 (CT/MR/DR/US/...)
 *   YYYY    : 年份
 *   SEQ     : 该模态+年度内自增序列 (5 位补零)
 *   CHECK   : 校验位 (加权 mod 10)
 * 取号通过 AccessionCounter 注入 (生产为 DB 号池, 测试/DB-less 回退进程内计数)。
 */

export interface AccessionCounterInput {
  tenantId: string;
  modality: string;
  year: number;
}

export type AccessionCounter = (
  input: AccessionCounterInput,
) => Promise<number>;

export interface AccessionNextOptions {
  year?: number;
  tenantId?: string;
  counter?: AccessionCounter;
}

export class AccessionPolicy {
  private readonly counters = new Map<string, number>();

  constructor(
    private readonly defaultYear: number = new Date().getFullYear(),
    private readonly counter?: AccessionCounter,
  ) {}

  private normalize(modality: string): string {
    return (
      (modality || "XX")
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "")
        .slice(0, 4) || "XX"
    );
  }

  private static checkDigit(body: string): string {
    let sum = 0;
    for (let i = 0; i < body.length; i += 1) {
      const char = body[i]!;
      const value = /[0-9]/.test(char) ? Number(char) : char.charCodeAt(0) % 10;
      sum += value * ((i % 2) + 1);
    }
    return String(sum % 10);
  }

  /** 生成下一个检查号; opts.year 可覆盖年度 (跨年/补录场景) */
  async next(modality: string, opts?: AccessionNextOptions): Promise<string> {
    const mod = this.normalize(modality);
    const year = opts?.year ?? this.defaultYear;
    const key = `${mod}-${year}`;
    const counter =
      opts && "counter" in opts
        ? opts.counter
        : opts?.tenantId
          ? this.counter
          : undefined;
    let seq: number;
    if (counter && opts?.tenantId) {
      seq = await counter({ tenantId: opts.tenantId, modality: mod, year });
    } else {
      seq = (this.counters.get(key) ?? 0) + 1;
    }
    this.counters.set(key, Math.max(this.counters.get(key) ?? 0, seq));
    return this.format(mod, seq, year);
  }

  /** 按序号格式化检查号 (预览/回填共用, 不改变计数) */
  format(
    modality: string,
    seq: number,
    year: number = this.defaultYear,
  ): string {
    const mod = this.normalize(modality);
    const body = `${mod}${year}${String(Math.max(0, seq)).padStart(5, "0")}`;
    return `${body}${AccessionPolicy.checkDigit(body)}`;
  }

  /** 当前已分配序列 (测试/审计用) */
  peek(modality: string, opts?: { year?: number }): number {
    const mod = this.normalize(modality);
    const year = opts?.year ?? this.defaultYear;
    return this.counters.get(`${mod}-${year}`) ?? 0;
  }

  /** 预览下一个检查号 (不改变任何计数; currentSeq 由调用方从号池只读取得) */
  peekNext(
    modality: string,
    opts?: { year?: number; currentSeq?: number },
  ): string {
    const mod = this.normalize(modality);
    const year = opts?.year ?? this.defaultYear;
    const seq = opts?.currentSeq ?? this.counters.get(`${mod}-${year}`) ?? 0;
    return this.format(mod, seq + 1, year);
  }

  /** 解析检查号 → 结构化字段 (校验失败返回 valid=false) */
  parse(accession: string): {
    valid: boolean;
    modality?: string;
    year?: number;
    seq?: number;
    check?: string;
  } {
    const m = /^([A-Z]{2,4})(\d{4})(\d{5})(\d)$/.exec(accession);
    if (!m) return { valid: false };
    const [, modality, yearStr, seqStr, check] = m;
    const body = `${modality}${yearStr}${seqStr}`;
    return {
      valid: AccessionPolicy.checkDigit(body) === check,
      modality,
      year: Number(yearStr),
      seq: Number(seqStr),
      check,
    };
  }
}

export const accessionPolicy = new AccessionPolicy();
