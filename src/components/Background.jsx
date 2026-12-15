/* Fixed single-chain-each-side backdrop + film grain. */
export default function Background() {
  return (
    <>
      <div className="bg" aria-hidden="true">
        <div className="bg__layer bg__layer--l" />
        <div className="bg__layer bg__layer--r" />
      </div>
      <div className="grain" aria-hidden="true" />
    </>
  );
}
