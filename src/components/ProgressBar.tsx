export default function ProgressBar({value}:{value:number}){return <div className="bar"><i style={{width:`${Math.max(0,Math.min(100,value))}%`}}/></div>}
