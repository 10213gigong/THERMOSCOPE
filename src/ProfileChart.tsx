type Props={field:Float32Array;nx:number;row:number;width:number};
export default function ProfileChart({field,nx,row,width}:Props){
  const values=Array.from({length:nx},(_,x)=>field[row*nx+x]);
  const min=Math.min(...values),max=Math.max(...values),span=Math.max(max-min,0.01);
  const points=values.map((value,x)=>`${40+x/(nx-1)*500},${14+(max-value)/span*112}`).join(' ');
  return <div className="profile-chart">
    <div className="profile-heading"><strong>중앙 단면 온도 프로파일</strong><span>Y = ${(row/(Math.max(1,field.length/nx-1))*width*0+row).toFixed(0)} GRID · X 방향</span></div>
    <svg viewBox="0 0 580 160" role="img" aria-label="최고 온도 위치 행의 X 방향 온도 분포">
      <line x1="40" y1="14" x2="40" y2="126" className="chart-axis"/>
      <line x1="40" y1="126" x2="540" y2="126" className="chart-axis"/>
      <line x1="40" y1="70" x2="540" y2="70" className="chart-grid"/>
      <polyline points={points} className="profile-line"/>
      <circle cx={40+(values.indexOf(max)/(nx-1))*500} cy="14" r="4" className="profile-point"/>
      <text x="34" y="12" textAnchor="end" className="chart-label">{max.toFixed(1)}°C</text>
      <text x="34" y="130" textAnchor="end" className="chart-label">{min.toFixed(1)}°C</text>
      <text x="40" y="146" className="chart-label">0 mm</text>
      <text x="540" y="146" textAnchor="end" className="chart-label">{(width*1000).toFixed(0)} mm</text>
    </svg>
  </div>;
}
