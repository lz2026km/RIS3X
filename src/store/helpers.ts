type SetFn<S> = {
  (
    partial: S | Partial<S> | ((state: S) => S | Partial<S>),
    replace?: false,
  ): void;
  (state: S | ((state: S) => S), replace: true): void;
};
type GetFn<S> = () => S;

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object") {
    const value = error as { error?: { message?: string }; message?: string };
    return value.error?.message ?? value.message ?? fallback;
  }
  return fallback;
}

function assertMutationResult(result: unknown, fallback: string): void {
  if (result === false || result === null) throw new Error(fallback);
  if (result && typeof result === "object" && "success" in result) {
    const response = result as {
      success: boolean;
      error?: { message?: string };
    };
    if (!response.success) throw new Error(response.error?.message ?? fallback);
  }
}

/**
 * store 的变更 API: 具体入参/返回由各 API 模块声明, 此处只表达
 * "可接受任意形态参数并返回未知结果", 调用处再按边界收窄。
 */
type CrudMutation = (...args: never[]) => Promise<unknown>;

/** set 的状态补丁: loading/error 为各 store 共有的字段, 其余为动态集合键 */
type CrudPatch = Partial<{ loading: boolean; error: string | null }> &
  Record<string, unknown>;

export interface CrudStoreConfig<Dto> {
  field: string;
  label: string;
  api: {
    list: () => Promise<
      Dto[] | { success: boolean; data?: Dto[]; error?: { message?: string } }
    >;
    create?: CrudMutation;
    update?: CrudMutation;
    delete?: CrudMutation;
  };
  methodName?: string;
  loadErrorMsg?: string;
}

export function createCrudStore<Dto>(config: CrudStoreConfig<Dto>) {
  const loadName = config.methodName ?? `load${capitalize(config.field)}`;
  const itemName = config.field.replace(/s$/, "");
  const itemCap = capitalize(itemName);
  const createName = `create${itemCap}`;
  const updateName = `update${itemCap}`;
  const deleteName = `delete${itemCap}`;
  const loadError = config.loadErrorMsg ?? `加载${config.label}失败`;

  return <S extends { loading: boolean; error: string | null }>(
    set: SetFn<S>,
    _get: GetFn<S>,
  ) => {
    // 状态的具体形状由各 store 声明; 这里在边界处断言补丁类型。
    const patch = (p: CrudPatch) => set(p as Partial<S>);

    const load = async () => {
      patch({ loading: true, error: null });
      try {
        const res = await config.api.list();
        if (Array.isArray(res)) {
          patch({ [config.field]: res, loading: false, error: null });
        } else if (res && typeof res === "object" && "success" in res) {
          const r = res as {
            success: boolean;
            data?: Dto[];
            error?: { message?: string };
          };
          if (r.success && Array.isArray(r.data)) {
            patch({ [config.field]: r.data, loading: false, error: null });
          } else {
            patch({ loading: false, error: r.error?.message ?? loadError });
          }
        } else {
          patch({ loading: false, error: loadError });
        }
      } catch (err) {
        patch({ loading: false, error: errorMessage(err, loadError) });
      }
    };

    // 动作对外是类型擦除的: 由各 store 的接口声明具体签名, 这里只做入参收窄。
    const actions: Record<string, (...args: unknown[]) => Promise<void>> = {
      [loadName]: load,
    };

    if (config.api.create) {
      actions[createName] = async (data: unknown) => {
        const failure = `创建${config.label}失败`;
        patch({ loading: true, error: null });
        try {
          const result = await (
            config.api.create as (data: unknown) => Promise<unknown>
          )(data);
          assertMutationResult(result, failure);
          await load();
        } catch (err) {
          patch({ loading: false, error: errorMessage(err, failure) });
        }
      };
    }

    if (config.api.update) {
      actions[updateName] = async (id: unknown, data: unknown) => {
        const failure = `更新${config.label}失败`;
        patch({ loading: true, error: null });
        try {
          const result = await (
            config.api.update as (
              id: string,
              data: Partial<Dto>,
            ) => Promise<unknown>
          )(String(id), data as Partial<Dto>);
          assertMutationResult(result, failure);
          await load();
        } catch (err) {
          patch({ loading: false, error: errorMessage(err, failure) });
        }
      };
    }

    if (config.api.delete) {
      actions[deleteName] = async (id: unknown) => {
        const failure = `删除${config.label}失败`;
        patch({ loading: true, error: null });
        try {
          const result = await (
            config.api.delete as (id: string) => Promise<unknown>
          )(String(id));
          assertMutationResult(result, failure);
          await load();
        } catch (err) {
          patch({ loading: false, error: errorMessage(err, failure) });
        }
      };
    }

    return actions;
  };
}
