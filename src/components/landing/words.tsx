/** A headline whose words rise into place one after another. It reads as normal text. */
export function Words({ children, className = "" }: { children: string; className?: string }) {
  return children.split(" ").map((word, i) => (
    <span key={i}>{i > 0 && " "}<span className="word"><span className={`word-in ${className}`} style={{ animationDelay: `${i * 55}ms` }}>{word}</span></span></span>
  ));
}
