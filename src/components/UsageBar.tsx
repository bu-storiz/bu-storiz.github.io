export default function UsageBar({count,max}:{count:number;max:number}){return <div className="usage"><span style={{width:`${max?Math.min(100,count/max*100):0}%`}}/></div>}
