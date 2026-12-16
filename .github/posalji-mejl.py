#!/usr/bin/env python3
"""Šalje Marku mejl dnevne provere preko Gmail-a.

    MAIL_USER=adresa@gmail.com MAIL_PASS=<lozinka za aplikaciju> \\
    MAIL_TO=markosima14@gmail.com python3 .github/posalji-mejl.py zdravlje-mejl.json

Mejl (naslov, HTML, tekst) sklapa `.github/zdravlje.js --mejl`. Pokreće ga
`.github/workflows/provera-forme.yml` jednom dnevno. MAIL_USER i MAIL_PASS su
GitHub tajne (Settings → Secrets and variables → Actions); MAIL_PASS je
Google-ova "lozinka za aplikaciju" (App password), ne prava lozinka naloga.
Bez njih se ništa ne šalje (samo upozorenje u logu).

MAIL_MARKER: fajl koji se napravi tek kad je mejl stvarno poslat (po njemu
GitHub zna da je današnji mejl otišao). MAIL_SERVER: host:port, podrazumevano
smtp.gmail.com:465.
"""
import json
import os
import smtplib
import ssl
import sys
import time
from email.message import EmailMessage
from email.utils import formataddr, formatdate, make_msgid


def load(path):
    try:
        with open(path, encoding='utf-8') as f:
            mail = json.load(f)
        if mail.get('subject') and mail.get('text'):
            return mail
    except (OSError, ValueError):
        pass
    # The check itself crashed before writing the email: that is news too.
    return {
        'subject': '❌ athleanfast.com: dnevna provera se nije izvršila',
        'text': 'Dnevna provera sajta danas nije uspela da se izvrši do kraja, pa se ne zna da li sve radi.\n'
                'Peca je dobio obaveštenje sa GitHub-a. Ako se ponovi i sutra, javi mu se.',
        'html': None,
    }


def send(msg, user, password):
    host, _, port = os.environ.get('MAIL_SERVER', 'smtp.gmail.com:465').rpartition(':')
    port = int(port)
    if port == 465:
        server = smtplib.SMTP_SSL(host, port, context=ssl.create_default_context(), timeout=30)
    else:
        server = smtplib.SMTP(host, port, timeout=30)
    with server:
        server.ehlo()
        if port != 465 and server.has_extn('starttls'):
            server.starttls(context=ssl.create_default_context())
            server.ehlo()
        # A local test relay may not ask for a login; Gmail always does.
        if server.has_extn('auth'):
            server.login(user, password)
        server.send_message(msg)


def main():
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    user = os.environ.get('MAIL_USER', '').strip()
    password = os.environ.get('MAIL_PASS', '').replace(' ', '').strip()
    to = [a.strip() for a in os.environ.get('MAIL_TO', '').split(',') if a.strip()]
    if not user or not password or not to:
        print('::warning::Mejl Marku nije poslat: nema tajni MAIL_USER i MAIL_PASS '
              '(GitHub → Settings → Secrets and variables → Actions) ili adrese MAIL_TO.')
        return 0

    mail = load(sys.argv[1])
    msg = EmailMessage()
    msg['Subject'] = mail['subject']
    msg['From'] = formataddr(('AthLean Fast provera', user))
    msg['To'] = ', '.join(to)
    msg['Date'] = formatdate(localtime=False)
    msg['Message-ID'] = make_msgid(domain=user.split('@')[-1])
    msg.set_content(mail['text'])
    if mail.get('html'):
        msg.add_alternative(mail['html'], subtype='html')

    last = None
    for attempt in range(3):
        try:
            send(msg, user, password)
            print(f'Mejl poslat: {mail["subject"]}')
            marker = os.environ.get('MAIL_MARKER')
            if marker:
                os.makedirs(os.path.dirname(marker) or '.', exist_ok=True)
                with open(marker, 'w', encoding='utf-8') as f:
                    f.write(mail['subject'] + '\n')
            return 0
        except smtplib.SMTPAuthenticationError as e:
            print('::error::Gmail ne prihvata prijavu. MAIL_PASS mora biti lozinka za aplikaciju '
                  '(myaccount.google.com/apppasswords), a MAIL_USER ta Gmail adresa. '
                  f'Odgovor: {e.smtp_code} {e.smtp_error!r}')
            return 1
        except (OSError, smtplib.SMTPException) as e:
            last = e
            time.sleep(15 * (attempt + 1))
    print(f'::error::Mejl nije poslat posle tri pokušaja: {last}')
    return 1


if __name__ == '__main__':
    sys.exit(main())
