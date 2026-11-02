type Props = {
  enabled: boolean; fee: string; charged: boolean;
  onEnabledChange: (enabled: boolean) => void;
  onFeeChange: (fee: string) => void;
  onChargedChange: (charged: boolean) => void;
};

export function DeliveryFeeFields({ enabled, fee, charged, onEnabledChange, onFeeChange, onChargedChange }: Props) {
  return <section className="panel form-panel">
    <div className="section-title"><span className="section-index">03</span><div><h2 className="display">Delivery fee</h2><p>Optional. Record the cost and choose who pays.</p></div></div>
    <label className="delivery-toggle"><input type="checkbox" checked={enabled} onChange={(e) => onEnabledChange(e.target.checked)} data-testid="checkbox-add-delivery" /><span>Add a delivery fee to this invoice</span></label>
    {enabled && <div className="delivery-fields">
      <label className="field"><span className="field-label">Delivery cost (OMR)</span><input className="control" type="number" min="0" step="0.001" required value={fee} onChange={(e) => onFeeChange(e.target.value)} placeholder="0.000" data-testid="input-delivery-fee" /></label>
      <label className="field"><span className="field-label">Who pays for delivery?</span><select className="control" value={charged ? 'customer' : 'business'} onChange={(e) => onChargedChange(e.target.value === 'customer')} data-testid="select-delivery-payer"><option value="business">We absorb the fee</option><option value="customer">Charge the customer</option></select></label>
      <p className="delivery-explanation">{charged ? 'The customer covers the driver’s fee. The same amount is recorded as a driver cost, so delivery adds no extra profit.' : 'We pay the driver’s fee. It reduces our profit, and the customer pays only for their items.'}</p>
    </div>}
  </section>;
}
