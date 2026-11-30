const STEPS = [
  {
    step: '01',
    title: '需求输入',
    body: '几天、住哪、和谁、想看什么，一句话就行。',
  },
  {
    step: '02',
    title: '条件解析',
    body: '文字只用来判断需求；地点、时间和门票由规则排，不临场编。',
  },
  {
    step: '03',
    title: '人工确认',
    body: '先看理解对不对，不对就改；确认后才生成。',
  },
  {
    step: '04',
    title: '行程生成',
    body: '按天排时间、步行和门票；换一个只动当天。',
  },
];

const FACTS = [
  '40 个地点保留来源、照片作者和核验日期',
  '每个地点都能点开看来源',
  '换一个地点，其他天不变，可以撤销',
  '没有实时数据的地方，会写“出发前查”',
];

const LIMITS = [
  '不保证实时房价、天气、营业时间和余票',
  '地点间距离是坐标估算，不是导航路线',
  '不接预订、支付或登录',
  '特殊展览和活动以场馆官网为准',
];

export function ProjectEvidence() {
  return (
    <section
      aria-labelledby="about-title"
      className="scroll-mt-24 border-t border-[#ece7dc] pt-12 text-[#1e2230] sm:pt-16"
      id="about"
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] lg:items-end">
        <h2
          className="font-heading text-4xl leading-[1.05] font-semibold tracking-[-0.03em] sm:text-5xl"
          id="about-title"
        >
          排程说明
        </h2>
        <p className="max-w-xl text-base leading-7 text-[#5b6470]">
          文字只用来判断你的描述；地点、时间、门票和换点，由 40
          个有来源地点和可测试的排程决定。
        </p>
      </div>

      <div className="mt-10 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((step) => (
          <article className="border-t border-[#ece7dc] pt-4" key={step.step}>
            <span className="text-xs font-semibold tracking-[0.16em] text-[#8c6a35]">
              {step.step}
            </span>
            <h3 className="mt-3 font-heading text-xl leading-tight font-semibold">
              {step.title}
            </h3>
            <p className="mt-2 text-sm leading-6 text-[#5b6470]">{step.body}</p>
          </article>
        ))}
      </div>

      <div className="mt-12 grid gap-8 border-t border-[#ece7dc] pt-8 sm:grid-cols-2">
        <div>
          <h3 className="text-sm font-semibold text-[#1e2230]">可以核对</h3>
          <ul className="mt-3 space-y-2.5">
            {FACTS.map((fact) => (
              <li className="flex gap-2.5 text-sm leading-6 text-[#5b6470]" key={fact}>
                <span aria-hidden="true" className="mt-0.5 shrink-0 text-[#8c6a35]">
                  —
                </span>
                {fact}
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-[#1e2230]">出发前你要知道</h3>
          <ul className="mt-3 space-y-2.5">
            {LIMITS.map((limit) => (
              <li className="flex gap-2.5 text-sm leading-6 text-[#5b6470]" key={limit}>
                <span aria-hidden="true" className="mt-0.5 shrink-0 text-[#8c6a35]">
                  —
                </span>
                {limit}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mt-8 flex flex-col gap-2 border-t border-[#ece7dc] pt-5 text-xs leading-5 text-[#5b6470] sm:flex-row sm:items-center sm:justify-between">
        <p>
          数据：City of Melbourne Open Data · Wikimedia Commons · Transport
          Victoria · Queen Victoria Market · BOM
        </p>
        <p>源代码在项目仓库</p>
      </div>
    </section>
  );
}
