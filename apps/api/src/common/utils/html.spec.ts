import { buildToc, htmlToText, sanitizeRichText } from './html.js';

describe('sanitizeRichText', () => {
  it('loại bỏ script, event handler và javascript: URL', () => {
    const dirty =
      '<p onclick="x()">A<script>alert(1)</script></p><a href="javascript:alert(1)">b</a><img src="x" onerror="alert(1)">';
    const clean = sanitizeRichText(dirty);
    expect(clean).not.toMatch(/script|onclick|onerror|javascript:/i);
    expect(clean).toContain('<p>A</p>');
  });

  it('thêm rel an toàn cho link ngoài', () => {
    expect(sanitizeRichText('<a href="https://example.com">x</a>')).toContain(
      'rel="noopener noreferrer nofollow"',
    );
  });

  it('chỉ giữ ảnh từ media hệ thống hoặc https', () => {
    const html = sanitizeRichText(
      '<img src="/api/v1/media/a.webp" alt="a"><img src="http://evil.test/x.png"><img src="data:image/png;base64,AAA">',
    );
    expect(html).toContain('/api/v1/media/a.webp');
    expect(html).not.toContain('evil.test');
    expect(html).not.toContain('data:');
  });
});

describe('htmlToText', () => {
  it('bỏ thẻ và gộp khoảng trắng', () => {
    expect(htmlToText('<p>Xin  <b>chào</b></p>\n<p>bạn &amp; tôi</p>')).toBe('Xin chào bạn & tôi');
  });
});

describe('buildToc', () => {
  it('gắn id không dấu, không trùng', () => {
    const { html, toc } = buildToc('<h2>Giới thiệu</h2><h3>Chi tiết</h3><h2>Giới thiệu</h2>');
    expect(toc.map((t) => t.id)).toEqual(['gioi-thieu', 'chi-tiet', 'gioi-thieu-2']);
    expect(html).toContain('<h2 id="gioi-thieu">');
  });
});
