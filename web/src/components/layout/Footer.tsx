// The no-break spaces and the one nowrap keep a license's name, a name and a
// year whole on a 320px phone, which broke them as CC BY- / SA 4.0 and
// Origin / (2026). A no-break space does not hold the hyphen in BY-SA.
export default function Footer() {
  return (
    <footer id="origin">
      <div className="foot-row">
        <div className="foot-legal">
          <span>Firmware &amp; web code — MIT</span>
          <span>
            Hardware, designs &amp; patterns&nbsp;— <span style={{ whiteSpace: 'nowrap' }}>CC BY-SA 4.0</span>
          </span>
          <span>Community patterns are licensed by their authors.</span>
        </div>
        <a href="/terms" className="foot-terms">Terms &amp; Privacy</a>
      </div>
      <div className="foot-meta">
        <span>
          <em className="wordmark">Patternflow</em> is a trademark of SeungHun&nbsp;Lee.
        </span>
        <span className="series">
          LED Synthesizer&nbsp;(2026) ·&nbsp;Origin&nbsp;(2026)
        </span>
      </div>
    </footer>
  );
}
