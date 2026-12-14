import type { ContentBlock } from '../pages/legalContentTypes';
import { POLICY_COPY } from '../constants/rentalPolicy.generated';

export const TERMS_OF_SERVICE_BLOCKS: ContentBlock[] = [
  { type: 'updated', text: `Last updated: ${POLICY_COPY.termsLastUpdated}` },
  {
    type: 'p',
    text: `Effective ${POLICY_COPY.termsEffectiveLabel} for bookings made on or after that date; earlier bookings keep the previous terms.`,
  },

  { type: 'section', title: '1. — Scope of RYR Services' },
  {
    type: 'p',
    text: 'These Terms of Service (the “Terms”) constitute a legally binding agreement and govern the relationship between you and Rent Your Ride, an operating name of RentYourRide Ltd. (“RYR” or “us” or “we”) regarding your access and use of the RYR website (the “Site”), and mobile application (the “App”). The RYR Sites, Apps, blogs and all related services (together, the “RYR Platform”). By creating an account with us or accessing or using the RYR Platform you accept and agree to be bound these Terms. If you do not agree with any of the terms of the Agreement, do not use or access the RYR Platform.',
  },
  {
    type: 'p',
    text: 'The terms of RYR’s Privacy Policy are incorporated herein by reference.',
  },
  {
    type: 'sub',
    id: '1.1',
    text: 'The RYR Platform is an online marketplace that enables registered users (“Users”) who offer services (Users who offer services are herein defined as “Hosts” and the services they offer are herein defined as “Host Services”) to publish and offer such Host Services on the RYR Platform (“Offerings”) and to communicate and transact directly with Users that are seeking to book such Host Services (Users using Host Services are “Guests”). Host Services shall be limited to the short-term rental of a vehicle owned by the Host for use by the Guest (“Offerings”) which rentals shall be subject to these Terms of Service and the Terms of the Rental Agreement and shall be for a period that is no longer than thirty (30) consecutive days.',
  },
  {
    type: 'sub',
    id: '1.2',
    text: 'For greater certainty, Offering shall not include or represent that the Host (or an employee of or individual acting for or behalf of the Host in any manner) will or may provide additional services to the Guest, such as operating the vehicle for the transportation of the Guest or any other persons or property.',
  },
  {
    type: 'sub',
    id: '1.3',
    text: 'As the provider of the RYR Platform, RYR does not own, create, sell, resell, provide, control, manage, offer, deliver, or supply any Offerings or Host Services. Hosts are solely responsible for their Offerings and Host Services. When a User transacts through the RYR Platform, they are entering into a contract directly with each other. RYR is not and does not become a party to or other participant in any contractual relationship between Users, nor is RYR responsible for subscribing for or maintaining insurance for the benefit of the Users. RYR is not acting as an agent in any capacity for any User, except as specified in these Terms of Service.',
  },
  {
    type: 'sub',
    id: '1.4',
    text: 'While we may assist in facilitating the resolution of disputes among Users, RYR has no control over and does not guarantee (i) the existence, quality, safety, suitability, or legality of any Offerings or Host Services, (ii) the truth or accuracy of any Offering descriptions, Ratings, Reviews, or other User Content (all as defined below), or (iii) the performance or conduct of any User or third party. RYR does not endorse any User, Offering or Host Services. RYR is not obligated to verify and does not guarantee that any information provided, including any information required to be provided pursuant to these Terms of Service, the RYR Platform or the Terms of the Rental Agreement (including but not limited to evidence of insurance and licensing) are in effect, truthful or accurate. Users should always exercise due diligence and care when deciding whether to accept and make use of an Offering, accept a booking request from a Guest, or communicate and interact with other Users, whether online or in person, and such due diligence should include the conducting of a thorough review of any available information, including any information required to be provided by any such Users or third-parties in accordance with the RYR Platform and the Terms of the Rental Agreement.',
  },
  {
    type: 'sub',
    id: '1.5',
    text: 'If you choose to use the RYR Platform as a Host, your relationship with RYR is limited to the provisions of these Terms of Service, and you are not an employee, agent, joint venturer or partner of RYR for any reason, and you act exclusively on your own behalf and for your own benefit, and not on behalf, or for the benefit, of RYR, and you shall not represent yourself as acting for or on behalf of RYR in any of the above capacities.',
  },
  {
    type: 'sub',
    id: '1.6',
    text: 'RYR cannot guarantee the continuous and uninterrupted availability and accessibility of the RYR Platform. RYR may at its sole discretion restrict the availability of the RYR Platform or certain portions thereof.',
  },

  { type: 'section', title: '2. — Eligibility and Use of the RYR Platform' },
  {
    type: 'sub',
    id: '2.1',
    text: 'You must be at least 18 years old and be capable of entering into legally binding contracts to access and use the RYR Platform or register an RYR Account. By accessing or using the RYR Platform you represent and warrant that you are 18 or older and have the legal capacity and authority to enter into a contract.',
  },
  {
    type: 'sub',
    id: '2.2',
    text: 'All Hosts must be ordinarily resident in Canada and all Guests are required to have a valid driver’s licence sufficient to operate the class of vehicle rented by the Guest in accordance with the requirements of local laws and insurance requirements and must be entitled to the benefit of all insurance coverage provided by the insurance companies.',
  },
  {
    type: 'sub',
    id: '2.3',
    text: 'You will comply with any and all common law and federal, provincial, municipal and local statutes, codes, ordinances, decrees, rules, regulations and by-laws, and judicial, executive, arbitral, administrative, ministerial, departmental or regulatory judgments, decrees, orders, decisions, rulings, awards, policies, requirements, standards and guidelines, at any time in force or effect.',
  },
  {
    type: 'sub',
    id: '2.4',
    text: 'RYR may make the access to and use of the RYR Platform, or certain areas or features of the RYR Platform, subject to certain conditions or requirements, such as completing a verification process, providing and uploading certain documentation, meeting specific quality or eligibility criteria, meeting Ratings or Reviews (as defined below) thresholds, or booking and cancellation history.',
  },
  {
    type: 'sub',
    id: '2.5',
    text: 'RYR cannot guarantee and does not assume any responsibility for the confirmation of any User’s identity. Notwithstanding the above, for transparency and fraud prevention purposes, and as permitted by applicable laws, we may, but have no obligation to (a) ask Users to provide a form of identification or other information, including driver’s licence verification through Didit, (b) request, undertake, obtain and review any additional information, checks, searches, reports, histories or registrations to the extent allowable by law in order to confirm the representations and warranties made by the Users pursuant to these Terms of Service or the information provided to RYR or to other Users in connection therewith.',
  },
  {
    type: 'sub',
    id: '2.6',
    text: 'You must register an account (“RYR Account”) to access and use certain features of the RYR Platform, such as creating or booking an Offering. You can register an RYR Account by providing us your first and last name, email address, and creating a password or connecting through an account with a third-party site or service (including Apple and Google).',
  },
  {
    type: 'sub',
    id: '2.7',
    text: 'You must provide accurate, current and complete information during the registration process and keep your RYR Account and public RYR Account profile page information up-to-date at all times.',
  },
  {
    type: 'sub',
    id: '2.8',
    text: 'You may not register more than one (1) RYR Account unless RYR authorizes you to do so. You may not assign or otherwise transfer your RYR Account to another party.',
  },
  {
    type: 'sub',
    id: '2.9',
    text: 'You agree to: notify us immediately if you become aware of any unauthorized use of your account, any breach in the confidentiality of your account records, or any breach or attempted breach of security involving the Site or any of the Services; cooperate with law enforcement agencies investigating any unlawful behaviour involving your account, the Site, or any of the Services; avoid accessing or attempting to access the non-public areas of this Site or any other user’s password-protected information; and maintain the security of your computer and the confidentiality of any passwords and security codes related to the Services.',
  },

  { type: 'section', title: '3. — RYR and User Content' },
  {
    type: 'sub',
    id: '3.1',
    text: 'RYR may, at its sole discretion, enable Users to (i) create, upload, post, send, receive and store content, such as text, photos, audio, video, or other materials and information on or through the RYR Platform (“User Content”); and (ii) access and view User Content and any content that RYR itself makes available on or through the RYR Platform, including proprietary RYR content and any content licensed or authorized for use by or through RYR from a third party (“RYR Content” and together with User Content, “Collective Content”).',
  },
  {
    type: 'sub',
    id: '3.2',
    text: 'The RYR Platform, RYR Content, and User Content may in its entirety or in part be protected by copyright, trademark, and/or other laws of Canada and other countries. You acknowledge and agree that the RYR Platform and RYR Content, including all associated intellectual property rights, are the exclusive property of RYR and/or its licensors or authorizing third-parties. You will not remove, alter or obscure any copyright, trademark, service mark or other proprietary rights notices incorporated in or accompanying the RYR Platform, RYR Content or User Content.',
  },
  {
    type: 'sub',
    id: '3.3',
    text: 'You will not use, copy, adapt, transmit, display, publish and perform, distribute and create compilations and derivative works from the Collective Content or license, sell, transfer or otherwise exploit the RYR Platform or Collective Content, except to the extent you are the legal owner of certain User Content or as expressly permitted in these Terms of Service. No licenses or rights are granted to you by implication or otherwise under any intellectual property rights owned or controlled by RYR or its licensors, other than as expressly granted in these Terms of Service.',
  },
  {
    type: 'sub',
    id: '3.4',
    text: 'The RYR Platform may contain links to third-party websites or resources (“Third-Party Services”). RYR is not responsible or liable for the availability or accuracy of such Third Party Services, or the content, products, or services available from such Third-Party Services. Links to such Third-Party Services are not an endorsement by RYR of such Third-Party Services.',
  },
  {
    type: 'sub',
    id: '3.5',
    text: 'By uploading User Content to the RYR Platform or otherwise Submitting (as defined below) any User Content to us to be publicly displayed, you automatically grant (or represent and warrant to us that the owners of such rights have expressly granted) to us a perpetual, irrevocable, worldwide, royalty-free, nonexclusive, assignable, sublicensable right and license to use, reproduce, modify, adapt, publicly display, public perform, publish, sublicense, translate, create derivative works of and distribute such User Content worldwide by means of the RYR Platform. The foregoing license does not grant us any ownership of such User Content except, however, you hereby assign to us your entire right, title and interest (including, without limitation, all patent rights, design rights, copyrights, trademarks, trade dress and trade secrets) in and to any modifications or improvements to our software or the RYR Platform which you may propose or make or which you and we may jointly propose or make. The foregoing license does not obligate us to do any of the things that the license permits (for instance, we are not obligated to display your User Content). In addition, you represent and warrant to us that: (a) you have the right to grant to us the foregoing license and that all rights of publicity and privacy and all so-called moral rights in such User Content have been waived; (b) that each person that created or appears in such User Content has explicitly consented to your uploading and Submitting the User Content and using their name and the band or act’s name, if applicable; (c) that we will owe no residuals, royalties or other fees in connection with making such User Content available on the RYR Platform; (d) that such User Content does not and will not violate, plagiarize, or infringe upon the rights of any third party, including copyright, trademark, trade secret, privacy, publicity, moral rights, or other personal or proprietary rights or contain libelous, defamatory, obscene, or otherwise unlawful material; and (e) that you are at least 18 years old. You understand that the technical processing and transmission of your User Content may involve transmission over various networks and technical and format changes to conform and adapt to requirements of the RYR Platform. You are solely responsible for the consequences of Submitting your User Content. We reserve the right to remove or decline to post any User Content without notice.',
  },
  {
    type: 'sub',
    id: '3.6',
    text: 'You will not list, post, upload, publish, submit or transmit any User Content that: (i) is in violation of these Terms of Service, (ii) is fraudulent, false, misleading or deceptive in any manner whatsoever; (ii) is defamatory, libelous, obscene, pornographic, vulgar or offensive; (iii) promotes discrimination, bigotry, racism, hatred, harassment or harm against any individual or group; (iv) is violent or threatening or promotes violence or actions that are threatening to any other person; (v) promotes illegal activities; or (vi) violates any other RYR policies as may be in place from time to time. RYR may, without prior notice, remove or disable access to any User Content that RYR finds to be in violation of these Terms or RYR’s then-current policies or standards, or otherwise may be harmful or objectionable to RYR, its Users, third parties, or property to be determined at the sole discretion of RYR.',
  },
  {
    type: 'sub',
    id: '3.7',
    text: 'The responsibility for your User Content rests solely with you. You must ensure that the User Content submitted is accurate, reliable, not misleading or otherwise in breach of these Terms of Service.',
  },
  {
    type: 'sub',
    id: '3.8',
    text: 'To promote the RYR Platform, User Content may be displayed on other websites, in applications, within emails, and in online and offline advertisements.',
  },

  { type: 'section', title: '4. — Your Privacy and Security' },
  {
    type: 'sub',
    id: '4.1',
    text: 'Although we have taken reasonable and appropriate measures to protect your personal information, we cannot and do not guarantee that the personal information you provide will not be intercepted or accessed by others. Please see our Privacy Policy for details regarding the manner in which we collect and use information about you, maintain the confidentiality of your personally identifiable information, and use technology and procedures to maintain the security of the RYR Platform. Your access or use of the RYR Platform constitutes your agreement to the terms and conditions of our Privacy Policy, and our use of information gathered about you in accordance with that policy. Our Privacy Policy may be revised from time to time. We may notify you of the changes by mail, email, or by posting a modified Privacy Policy on our Site. Your continued use of the Site or the RYR Platform following such notification or posting will constitute your acceptance of the revised Privacy Policy. Accordingly, please check the Site regularly for revisions to the Privacy Policy. Websites linked to this Site may publish separate privacy and security policies in connection with your use of their sites and services. Please refer to their rules whenever you leave this Site. Our Privacy Policy is deemed incorporated by reference into this Agreement.',
  },

  { type: 'section', title: '5. — RYR Fees' },
  {
    type: 'sub',
    id: '5.1',
    text: 'RYR may charge fees to Hosts (“Service Fees”) and/or Guests (“Guest Fees”) (collectively, “RYR Fees”) in consideration for the use of the RYR Platform. For Guests, the Guest Fee is the trip fee: 10% of the trip price after any discount, shown at checkout as “Trip fee”. The trip fee is refunded when a trip is cancelled according to the RYR Cancellation Policy. Service Fees are 25% of the daily rate, deducted from the Host’s payout and shown as “Service fee”; Hosts keep 75% of the daily rate. Extras, delivery and after-trip charges paid by Guests go to the Host in full. After-trip charges may include a processing fee of 10% of the charge (minimum CAD $1). See Fees and charges on the Site for details.',
  },
  {
    type: 'sub',
    id: '5.2',
    text: 'Any applicable RYR Fees (including any applicable Taxes, as defined below) applicable to a Host or Guest in respect of an Offering will be displayed prior to a Host publishing or a Guest booking an Offering. RYR reserves the right to change the RYR Fees at any time, provided that any such changes to the RYR Fees shall not apply retroactively to any Offerings booked prior to the effective date of such change.',
  },
  {
    type: 'sub',
    id: '5.3',
    text: 'You are responsible for paying any RYR Fees that you owe to RYR. The applicable RYR Fees are due and payable and collected by RYR Payments pursuant to these Terms. Except as otherwise provided in these Terms, RYR Fees are non-refundable.',
  },
  {
    type: 'sub',
    id: '5.4',
    text: 'When you provide RYR a payment method, you authorize RYR, or third-party service providers acting on behalf of RYR, to store your payment credential for future use in the event you owe RYR any money. You authorize RYR to use stored payment credentials for balances, including for Trip costs, service fees, guest fees, processing fees, after-trip charges, late return fees, late extension fees, extension costs and claims costs, and related administrative fees. In some cases, our payment processors have arrangements with card networks to automatically update stored payment credentials whenever you receive a new card (e.g., replacing an expired card or one that was reported lost or stolen) and we will rely on such updates to stored payment credentials for balances.',
  },
  {
    type: 'sub',
    id: '5.5',
    text: 'RYR and its service providers will employ all legal methods available to collect amounts due, including the engagement of collection agencies or legal counsel. RYR, or the collection agencies we retain, may also report information about your RYR Account to credit bureaus. As a result, late payments, missed payments, or other defaults on your RYR Account may be reflected in your credit report. In addition to the amount due, delinquent accounts or chargebacks will be charged with fees and/or charges that are incidental to the collection of delinquent accounts or chargebacks including, but not limited to, collection fees, convenience fees, and/or other third party charges. If you wish to dispute the information RYR reported to a credit bureau (i.e., Experian, Equifax, or TransUnion), please contact support@rentyourride.ca. If you wish to dispute the information a collection agency reported to a credit bureau regarding your RYR Account, you must contact the collection agency directly.',
  },
  {
    type: 'sub',
    id: '5.6',
    text: 'Travel credit and invites: eligible Users may receive travel credit (for example $25 when a friend signs up with an invite code). Credit applies to the trip price, not the trip fee or after-trip charges. It cannot be cashed out, does not expire while the RYR Account remains open, and returns in full if a trip is cancelled. One welcome credit per new RYR Account unless RYR states otherwise.',
  },

  { type: 'section', title: '6. — Terms Specific for Hosts' },
  {
    type: 'sub',
    id: '6.1',
    text: 'When creating and publishing an Offering through the RYR Platform you must (a) provide complete and accurate information about your Host Services (such as vehicle description and location), (b) disclose any deficiencies, restrictions and requirements that apply to the vehicle or the Offering and (c) provide any other pertinent information as may be required or requested by RYR from time to time. You are responsible for keeping your Offering information up-to-date at all times. RYR reserves the right to require certain details or Images (as defined below) to be included in Offerings.',
  },
  {
    type: 'sub',
    id: '6.2',
    text: 'You are responsible for setting a price for your Offering (“Offering Fee”). Once a Guest requests a booking of your Offering, you may not request that the Guest pay a higher price than in the booking request.',
  },
  {
    type: 'sub',
    id: '6.3',
    text: 'Any terms and conditions included in your Offering shall not conflict with these Terms of Service or the Rental Agreement.',
  },
  {
    type: 'sub',
    id: '6.4',
    text: 'Pictures and videos (collectively, “Images”) used in your Offerings must not be misleading and must accurately reflect the vehicle that is the subject of the Offering.',
  },
  {
    type: 'sub',
    id: '6.5',
    text: 'The placement and ranking of Offerings in search results on the RYR Platform may be ordered or otherwise determined by RYR at its sole discretion.',
  },
  {
    type: 'sub',
    id: '6.6',
    text: 'When you accept a booking request by a Guest, you are entering into a legally binding agreement with the Guest and are required to provide your Host Service(s) to the Guest as described in your Offering and pursuant to the Terms of the Rental Agreement. You also agree to pay the applicable Service Fee and any applicable Taxes, which will be collected pursuant to these Terms.',
  },
  {
    type: 'sub',
    id: '6.7',
    text: 'Every Host shall (a) prior to publishing any Offerings, (b) at all times that they are listing or maintaining any Offerings and (c) for the entirety of the term of any accepted Offerings:',
    letters: [
      {
        mark: '(a)',
        text: 'ensure that all vehicles that are the subject of any such offering are registered with proper insurance coverage that covers the use of peer to peer vehicle rentals; and',
      },
      {
        mark: '(b)',
        text: 'maintain in full force and effect vehicle insurance through an accredited insurance corporation for all vehicles that are the subject of any such Offering;',
      },
    ],
  },
  {
    type: 'p',
    text: 'It shall be your responsibility to review any respective insurance policy carefully, and in particular to make sure that you are familiar with and understand any exclusions to, and any deductibles that may apply for, such insurance policy, including, but not limited to, whether or not the insurance policy will cover the actions or inactions of Guest while making use of the Host Services.',
  },
  {
    type: 'sub',
    id: '6.8',
    text: 'You represent and warrant that any Offering you post and the booking of, or any Host Services will (i) not breach any agreements you have entered into with any third parties, and (ii) comply with all applicable laws, Tax requirements, and other rules and regulations (including having all required permits, licenses and registrations, including with the vehicle insurance corporation).',
  },

  { type: 'section', title: '7. — Terms Specific for Corporate Hosts' },
  {
    type: 'sub',
    id: '7.1',
    text: 'If you decline a protection plan made available via the Services (such as if you choose to offer your own corporate/rental policy to guests) or where no protection plan is offered via the Services you are a “Corporate Host.”',
  },
  {
    type: 'sub',
    id: '7.2',
    text: 'When you decline a RYR protection package or where no protection package is offered, you waive, on behalf of yourself and any affiliated individuals (including, but not limited to, employees, employers, associates, contractors, or any other related personnel) or entities (whether they be corporations, partnerships, sole proprietorships, limited liability companies, or otherwise) (collectively, “Affiliates”) any protection plan normally offered via the Services, to you or any Affiliates, your vehicles, and any Guests using those vehicles through RYR.',
  },
  {
    type: 'sub',
    id: '7.3',
    text: 'When you choose to provide your own corporate rental insurance in Canada, or where no protection or insurance is offered via the Services in your region, you, as the host, or an authorized representative acting on behalf of the host, shall be exclusively responsible for providing corporate rental insurance coverage for any reservation of your vehicles through RYR. You shall carry no less than the minimum applicable liability and/or physical damage automobile insurance for your vehicle and the Guest.',
  },
  {
    type: 'sub',
    id: '7.4',
    text: 'When you select to decline a protection plan or where none is offered in your region, you represent and warrant that (1) you are a licensed corporate rental car company or are authorized to act on behalf of and bind a corporate rental car company in connection with listing vehicles on RYR, or (2) you are an individual or company, or are authorized to act on behalf of, and bind a company, that can offer corporate rental car insurance to guests.',
  },
  {
    type: 'sub',
    id: '7.5',
    text: 'You further acknowledge and agree that you shall receive no protection or coverage from RYR or any affiliates, whether that be financial responsibility for physical damage, third-party liability protection, uninsured or underinsured motorist coverage, PIP or any similar coverage or indemnification, roadside assistance, or trust and safety support as part of a booking of your vehicle when you have chosen to provide your own corporate rental insurance.',
  },
  {
    type: 'sub',
    id: '7.6',
    text: 'You shall add RYR as an additional insured on all applicable automobile and excess liability policies. These provisions replace and supersede any representation made by RYR, or those acting on behalf of RYR, including but not limited to statements made on the Services, these Terms, Help Center, Policies, emails, and/or marketing materials, concerning protection plans, insurance, and roadside assistance otherwise offered to host and guests when the hosts do not decline protection via the Services.',
  },
  {
    type: 'sub',
    id: '7.7',
    text: 'RYR reserves the right to, but does not commit to, satisfy itself that you are, or are acting on behalf of, a licensed corporate rental car company and have the ability to offer corporate auto rental insurance to guests of your vehicles when you choose to decline protection. If RYR has any concerns in this regard, you agree that RYR can automatically, and in its sole discretion, default all of your vehicles to a protection plan of our choice, along with its associated fees (if offered in your region), remove your listings, or suspend your RYR Account.',
  },
  {
    type: 'sub',
    id: '7.8',
    text: 'If you lose the ability to offer corporate rental insurance to your guests (for example, your policy has been canceled or nonrenewed), you must immediately change the status of your vehicle. If the change is temporary, you can deactivate your vehicle(s). If you need to permanently change the protection plan for your vehicle(s) back to a protection plan made available via the Services, contact us at support@rentyourride.ca. Never let a guest pick up a vehicle or continue to use a vehicle without providing them insurance coverage.',
  },
  {
    type: 'sub',
    id: '7.9',
    text: 'You must disclose on your listing page any applicable additional fees, costs, and/or taxes you assess in addition to other requirements you may impose (such as if you do not accept debit cards, for example).',
  },
  {
    type: 'sub',
    id: '7.10',
    text: 'You must never surprise guests with hidden costs or requirements at pick-up. RYR reserves the right, in its sole discretion, to default your vehicles to a protection plan of our choice, remove your listings, or suspend your RYR Account for failure to be transparent with guests about fees, costs, and requirements in your vehicle listing page.',
  },
  {
    type: 'sub',
    id: '7.11',
    text: 'You acknowledge that the actual damages likely to result from your breach of this section are difficult to estimate accurately and would be difficult for RYR to prove with certainty. You will pay RYR CAD$5000 per breach in liquidated damages to compensate RYR for any such conduct. This amount is not intended as a punishment for any such breach, but rather as a reasonable estimate where actual damages are difficult to estimate accurately and/or prove with certainty.',
  },
  {
    type: 'sub',
    id: '7.12',
    text: 'You shall defend, indemnify, and hold RYR, its subsidiaries, affiliates, employees, officers, directors, and agents, and any of your Guests, harmless from and against any and all claims, demands, suits, judgments, costs, expenses, liabilities, attorneys fees, damages, consequential damages, punitive damages, property damage, personal injury, theft or otherwise, without limitation, related to or arising out of any reservation or use of any vehicles, including without limitation, any vehicle damage, personal injury or property damage where you have declined a protection plan made available via the Services or one is not available in your region.',
  },

  { type: 'section', title: '8. — Terms Specific for Guests' },
  {
    type: 'sub',
    id: '8.1',
    text: 'You can book an Offering available on the RYR Platform by following the booking process on the RYR Platform. All applicable charges and fees, including the Offering Fee, Guest’s Fee and any applicable Taxes (collectively, “Total Fees”) will be presented to you prior to the completion of a booking. You agree to pay the Total Fees for any booking requested in connection with your RYR Account.',
  },
  {
    type: 'sub',
    id: '8.2',
    text: 'Upon receipt of a booking confirmation from RYR, a legally binding agreement is formed between you and the Host on the Terms of the Rental Agreement.',
  },
  {
    type: 'sub',
    id: '8.3',
    text: 'Only the Guest named on the booking may drive the vehicle. Additional drivers are not supported on the RYR Platform.',
  },
  {
    type: 'sub',
    id: '8.4',
    text: 'You understand that a confirmed booking of an Offering is a limited license granted to you by the Host to possess and use the vehicle underlying the Hosts Services for the term of your booking, during which time the Host (only where and to the extent permitted by applicable law) retains the right to repossess the vehicle, subject to your agreement with the Host.',
  },
  {
    type: 'sub',
    id: '8.5',
    text: `You agree to return the vehicle no later than the return time that the Host specifies in the Offering (as changed by any extension under Section 8.8) or such other time as mutually agreed upon between you and the Host. ${POLICY_COPY.graceNote} Returns and extensions within that grace period are free. If you retain possession of the vehicle past the return time and the grace period without the Host’s consent (“Overhold”), you no longer have a license to possess and use the vehicle and the Host shall be entitled to all remedies available at law. In addition, you agree to pay the late return fees set out in Section 8.7 to cover the inconvenience suffered by the Host, plus all applicable Guest Fees, Taxes, and any legal expenses incurred by the Host to repossess the vehicle (collectively, “Overhold Fees”). RYR Payments can collect Overhold Fees from you pursuant to these Terms of Service.`,
  },
  {
    type: 'sub',
    id: '8.6',
    text: 'You are solely responsible for returning the vehicle in the condition it was in when you took possession. You are responsible for your own acts and omissions and are also responsible for the acts and omissions of any passengers or individuals whom you provide access to, the vehicle, other than the Host.',
  },

  {
    type: 'sub',
    id: '8.7',
    text: `Late return fees. ${POLICY_COPY.lateReturnRule} See also the Fees and charges page on the Site.`,
  },
  {
    type: 'sub',
    id: '8.8',
    text: `Extensions and the late extension fee. You may ask the Host for more time by requesting an extension through the RYR Platform, ideally before the return time. An extension is a Booking Modification under Section 9.1, is subject to the Host’s acceptance and the vehicle’s availability, and is priced at the normal extension price, in whole days (see Booking times on the Site). ${POLICY_COPY.lateExtensionRule}`,
  },
  {
    type: 'sub',
    id: '8.9',
    text: `Booking the same vehicle again (automatic extension). ${POLICY_COPY.autoExtendRule}`,
  },
  {
    type: 'sub',
    id: '8.10',
    text: `Automatic late charges. ${POLICY_COPY.lateReturnAutomatic} ${POLICY_COPY.paymentMethodsRule} The late return fees in Section 8.7 and the late extension fee in Section 8.8 are never charged together for the same hours.`,
  },
  {
    type: 'sub',
    id: '8.11',
    text: `The late extension fee in Section 8.8 and the automatic late charges in Section 8.10 apply to bookings made on or after ${POLICY_COPY.termsEffectiveLabel}. Bookings made before that date keep the previous terms for late returns and extensions.`,
  },

  { type: 'section', title: '9. — Booking Modifications, Cancellations and Refunds' },
  {
    type: 'sub',
    id: '9.1',
    text: 'Hosts and Guests are responsible for any modifications to a booking that they make through the RYR Platform (“Booking Modifications”), and agree to pay any additional Offering Fees, Service Fees or Guest Fees and/or Taxes associated with such Booking Modifications.',
  },
  {
    type: 'sub',
    id: '9.2',
    text: 'For the period beginning at the acceptance of the booking request and ending twenty-four (24) hours prior to the commencement of the booking (the “Cancellation Period”), Guests can cancel a confirmed booking, and RYR Payments will provide to the Guest a full refund of the Total Fees for such booking. Guests who book a trip that starts within twenty-four (24) hours also receive a full refund if they cancel within one (1) hour of booking. Pending booking requests may be withdrawn at any time for a full refund. If a Guest cancels after the Cancellation Period (or does not show up), the Guest pays one day of the trip cost on a booking of two (2) days or more, or half the trip cost on a shorter booking, plus half of any delivery fee; the trip fee and the remainder of the Total Fees are refunded, and the Host receives their share of the amount kept. Cancellations during an active trip are not refunded. Returning the car early does not refund the unused days. If the car breaks down or is unsafe and the Guest cannot continue, the unused days are refunded. If the Host cancels, the Guest receives a full refund. Travel credit applied to the booking is returned in full. Unless the booking is cancelled during the Cancellation Period (or under the one-hour grace, pending-request, or Host-cancel rules), or where extenuating circumstances exist (such circumstances to be determined at the sole discretion of RYR), any amounts due to the Host pursuant to the terms of the accepted Offering (or a portion thereof) will be remitted to the Host by RYR Payments pursuant to the RYR Cancellation Policy and these Terms of Service.',
  },
  {
    type: 'sub',
    id: '9.3',
    text: 'Where a booking is cancelled by a Host outside of the Cancellation Period, the Host may be subject to a cancellation fee as set out in the RYR Cancellation Policy (“Cancellation Fees”). As an Host, you agree to pay any such Cancellation Fees.',
  },
  {
    type: 'sub',
    id: '9.4',
    text: 'If a Host cancels a confirmed booking, the Guest will receive a full refund of the Total Fees for such booking and RYR may publish an automated review on the Offering cancelled by the Host indicating that a booking was cancelled. In addition, RYR may (i) keep the calendar for the Offering unavailable or blocked for the dates of the cancelled booking, and/or (ii) if the cancellation occurred after the Cancellation Period, impose a cancellation fee, unless the Host has a valid reason for cancelling the booking that constitutes extenuating circumstances (such circumstances to be determined at the sole discretion of RYR) or has legitimate concerns about the Guest’s behaviour (to be determined at the sole discretion of RYR).',
  },
  {
    type: 'sub',
    id: '9.5',
    text: 'In certain circumstances, RYR may decide, in its sole discretion, that it is necessary to cancel a confirmed booking and make appropriate refund and payout decisions. This may occur (i) where RYR believes in good faith, while taking the legitimate interests of both parties into account, this is necessary to avoid significant harm to RYR, other Users, third parties or property, or (ii) for any of the reasons set out in these Terms of Service.',
  },
  {
    type: 'sub',
    id: '9.6',
    text: 'Users may contact RYR to send or request money for refunds, additional Host Services or Claims related to bookings. RYR will assist with recovering these without guarantee in pursuant to these Terms of Service.',
  },

  { type: 'section', title: '10. — Ratings and Reviews' },
  {
    type: 'sub',
    id: '10.1',
    text: 'Subject to restrictions as may be determined by RYR, Guest and Hosts can leave a public review (“Review”) and submit a star rating (“Rating”) about each other. Any Ratings or Reviews reflect the opinion of individual Users and do not reflect the opinion of RYR. Ratings and Reviews are not verified by RYR for accuracy and may be incorrect or misleading.',
  },
  {
    type: 'sub',
    id: '10.2',
    text: 'Ratings and Reviews by Guests and Hosts must be fair, truthful and factual, may not be misleading and may not contain any offensive or defamatory language and must otherwise comply with these Terms of Service.',
  },
  {
    type: 'sub',
    id: '10.3',
    text: 'We may, but have no obligation to, monitor, edit or remove content that we determine in our sole discretion is unlawful, offensive, threatening, libellous, defamatory, pornographic, obscene or otherwise objectionable or violates any party’s intellectual property or these Terms of Service.',
  },
  {
    type: 'sub',
    id: '10.4',
    text: 'You agree that your Ratings and Reviews will not violate any right of any third-party, including copyright, trademark, privacy, personality or other personal or proprietary right. You further agree that your Ratings and Reviews will not contain libellous or otherwise unlawful, abusive or obscene material, or contain any computer virus or other malware that could in any way affect the operation of the RYR Platform or any related website.',
  },
  {
    type: 'sub',
    id: '10.5',
    text: 'You may not use a false e-mail address, pretend to be someone other than yourself, or otherwise mislead us, Users or third-parties including as to the origin of any comments. You may not manipulate the Ratings and Reviews system in any manner, such as instructing a third party write a positive or negative Review about another User. You are solely responsible for any comments you make and their accuracy. We take no responsibility and assume no liability for any comments posted by you or any third-party.',
  },
  {
    type: 'sub',
    id: '10.6',
    text: 'Reviews are shared when both the Guest and Host have submitted a Review, or after fourteen (14) days from the end of the booking, whichever comes first.',
  },

  { type: 'section', title: '11. — Damage to Vehicles, User Disputes' },
  {
    type: 'sub',
    id: '11.1',
    text: 'If a Host claims and provides evidence that a Guest has returned the vehicle that is the subject of an Offering damage or any personal or other property of the Hosts in connection with the Host’s Services are missing or damaged, or where the Guest’s use of the Hosts Services results in the Host incurring a ticket, expense, fee or other cost (a “Claim”), the Host can seek compensation from the Guest through the RYR Platform. In the event a Claim is brought to RYR, the Guest will be given an opportunity to respond to any such Claim. If the Guest agrees to pay the Host, or RYR determines in its sole discretion that the Guest is responsible for the Claim in accordance with these Terms of Service, RYR will collect any such payment from the Guest required to cover the Claim pursuant to these Terms of Service.',
  },
  {
    type: 'sub',
    id: '11.2',
    text: 'Users agree to cooperate with and assist RYR in good faith, and to provide RYR with such information and take such actions as may be reasonably requested by RYR, in connection with any Claims or other complaints or claims made by Users relating to the Host’s Services, such related vehicle or any personal or other property of the Host. A User shall, upon RYR’s reasonable request and at no cost to the User, participate in mediation or a similar resolution process with another User, which process will be conducted by RYR or a third party selected by RYR.',
  },
  {
    type: 'sub',
    id: '11.3',
    text: 'If you are a Guest or a Host, you understand and agree that RYR may make a claim under any insurance policy held by you related to any damage or loss that you may have caused, or been responsible for, to a vehicle or any personal or other property. You agree to cooperate with and assist RYR in good faith, and to provide RYR with such information as may be reasonably requested by RYR, to make a claim under any such policies of insurance, including, but not limited to, executing documents and taking such further acts as RYR may reasonably request to assist RYR in accomplishing the foregoing.',
  },

  { type: 'section', title: '12. — Payment Services' },
  {
    type: 'sub',
    id: '12.1',
    text: 'RYR provides payments services to Users, including payment collection services, payments and payouts, in connection with and through the RYR Platform (“Payment Services”).',
  },
  {
    type: 'sub',
    id: '12.2',
    text: 'Your access to or use of certain Payment Services may be subject to, or require you to accept, additional terms and conditions.',
  },
  {
    type: 'sub',
    id: '12.3',
    text: 'RYR cannot guarantee the continuous and uninterrupted availability and access to the Payment Services and may restrict the availability of the Payment Services, or certain services or features thereof, to carry out maintenance on, improve, enhance and modify the Payment Services or introduce new Payment Services from time to time.',
  },
  {
    type: 'sub',
    id: '12.4',
    text: 'Users may be required to add a financial instrument to their RYR Account in order to use the RYR Platform, publish or accept an Offering. Such financial instruments could include a credit card, debit card, a digital wallet such as Apple Pay or Google Pay, or other payment method that is accepted on the RYR Platform from time to time (for Guests, a “Payment Method” and for Hosts, a “Payout Method”). Host payout accounts are provided through Stripe.',
  },
  {
    type: 'sub',
    id: '12.5',
    text: 'In order to add a Payment Method or Payout Method, you will be required to provide customary billing information including your name, billing address, and financial instrument information (or, for Apple Pay and Google Pay, the payment details that your wallet provider shares with us) either to RYR or, if applicable, a third-party payment processor such as Stripe. You must provide up-to-date, accurate, and complete information when adding a Payment Method or Payout Method, and you are required to keep your Payment Method and Payout Method up-to-date and accurate at all times. For Guests booking a vehicle with a credit or debit card, the cardholder name on the card must match the legal name on your driver\'s licence as verified through Didit. This rule applies to cards only; payments made with Apple Pay or Google Pay do not require it. RYR may decline or cancel a booking when card names do not match, to reduce fraud and unauthorized use of payment cards. You are solely responsible for the accuracy and completeness of your Payment Method and Payout Method information. RYR is not responsible for any loss suffered by you as a result of your failure to provide accurate and complete Payment Method and Payout Method information.',
  },
  {
    type: 'sub',
    id: '12.6',
    text: 'When you add a Payment Method during checkout, the Payment Method will be automatically saved to your RYR Account to be used in future transactions, or otherwise in accordance with these Terms of Service.',
  },
  {
    type: 'sub',
    id: '12.7',
    text: 'RYR or a third party payment processor may verify a Payment Method by initiating a payment of a nominal amount, which nominal amount shall either be refunded to the User or applied against and fees or amounts owing by the User.',
  },
  {
    type: 'sub',
    id: '12.8',
    text: 'Payment Methods and Payout Methods may involve the use of third-party payment service providers. These service providers may charge you additional fees when processing payments and payouts when you utilize the Payment Services and which may include deducting any such charges from the payout amount. RYR is not responsible for the fees of any third party payments processors and RYR shall not be liable for same.',
  },
  {
    type: 'sub',
    id: '12.9',
    text: 'Your Payment Method or Payout Method may also be subject to additional agreements or terms and conditions of the third-party payment service provider. It is your responsibility to review these terms and conditions prior to adding a Payment Method or Payout Method.',
  },
  {
    type: 'sub',
    id: '12.10',
    text: 'You authorize RYR to collect and store your Payment Method information and charge your Payment Method as outlined in these Terms of Service. If your Payment Method’s account information changes (e.g., account number, routing number, expiration date) as a result of re-issuance or otherwise, we may acquire that information from our financial services partner or your bank and update your Payment Method on file in your RYR Account.',
  },
  {
    type: 'sub',
    id: '12.11',
    text: 'In most circumstances, RYR will collect the Total Fees from a Guest by charging the Guest’s Payment Method once the booking request is accepted by the Host, or immediately when instant book is used.',
  },
  {
    type: 'sub',
    id: '12.12',
    text: 'In order to receive a payout you must have a valid Payout Method linked to your RYR Account. RYR will generally initiate payouts to your selected Payout Method through Stripe on the day after each trip ends, subject to these Terms of Service; banks usually show the deposit within about two business days. Hosts may elect weekly payouts on Mondays in payout settings. RYR may delay or cancel any payout for purposes of preventing unlawful activity or fraud, risk assessment, security, or investigation or otherwise in accordance with these Terms of Service.',
  },
  {
    type: 'sub',
    id: '12.13',
    text: 'Your payout for a booking will be the Offering Fee less applicable Service Fees and Taxes. RYR is also entitled to withhold or deduct any other amounts owing by you to RYR or to other Users, including with respect to prior Offerings.',
  },
  {
    type: 'sub',
    id: '12.14',
    text: 'All amounts, including Guest Fees, Service Fees, Offering Fees and Taxes, referenced in the RYR Platform shall be in Canadian Dollars. The payment of all such Guest Fees, Service Fees, Offering Fees and Taxes remittance by RYR of payouts shall take place in Canadian Dollars.',
  },
  {
    type: 'sub',
    id: '12.15',
    text: 'RYR at its discretion may limit the value of each individual payout. If you are due an amount above that limit, RYR may issue multiple payouts (potentially over multiple days).',
  },
  {
    type: 'sub',
    id: '12.16',
    text: 'You authorize RYR to charge your Payment Method the Total Fees for any and all bookings requested in connection with your RYR Account. Upon successful completion of the charge to your Payment Method your requested booking you will receive a confirmation email.',
  },
  {
    type: 'sub',
    id: '12.17',
    text: 'You authorize RYR to collect any amounts due by charging the Payment Method for:',
    letters: [
      {
        mark: '(a)',
        text: 'any bookings made in connection with your RYR Account. You hereby authorize RYR provided at checkout;',
      },
      {
        mark: '(b)',
        text: 'Overhold Fees payable under these Terms of Service;',
      },
      {
        mark: '(c)',
        text: 'Cancellation Fees payable under these Terms of Service and the RYR Cancellation Policy;',
      },
      {
        mark: '(d)',
        text: 'any costs and expenses RYR incurs in collecting the Overhold Fees;',
      },
      {
        mark: '(e)',
        text: 'the payment of a Claim that you agree to pay or that RYR determines that you are responsible for pursuant to Section 5, 9, and 11 of these Terms of Service;',
      },
      {
        mark: '(f)',
        text: 'late return fees, late extension fees and extension costs payable under Section 8 of these Terms of Service;',
      },
    ],
  },
  {
    type: 'p',
    text: 'either directly by RYR or indirectly, via a third-party online payment processor, and/or by one or more of the payment methods available on the RYR Platform (such as gift cards).',
  },
  {
    type: 'sub',
    id: '12.18',
    text: 'If RYR is unable collect any amounts due by charging your selected Payment Method, you authorize RYR to charge any other Payments Methods on file in your RYR Account (unless at the time of the charge the authorization to charge such Payment Method(s) has been removed). You also authorize RYR to charge any Payment Method on file in your RYR Account in the event of a Claim pursuant to Section 11 (“Damage to Vehicles, User Disputes”) or in respect of Overhold Fees, late return fees, late extension fees or Cancellation Fees.',
  },
  {
    type: 'sub',
    id: '12.19',
    text: 'Each User collecting payment for services provided via the RYR Platform (such as Host Services or transactions facilitated in resolving a Claim) (“Providing User”) hereby appoints RYR as the Providing User’s payment collection agent solely for the limited purpose of accepting funds from Users purchasing such services or resolving such Claims (“Purchasing User”).',
  },
  {
    type: 'sub',
    id: '12.20',
    text: 'Each Providing User agrees that payment made by a Purchasing User through the RYR Platform shall be considered the same as if the payment had been made directly to the Providing User and the Providing User agrees to provide the Host Services to the Purchasing User pursuant to the Terms of the Rental Agreement in the same manner as if the Providing User had received the payment from Purchasing User directly.',
  },
  {
    type: 'sub',
    id: '12.21',
    text: 'Each Providing User agrees that RYR may refund the Purchasing User in accordance with these Terms of Service and the RYR Cancellation Policy. Each Providing User understands that RYR’ obligation to pay the Providing User is subject to and conditional upon the receipt of any such payments by the Purchasing User. Notwithstanding RYR may be the limited payment collection agent of the Providing User, RYR shall be in no way liable for any acts or omissions of the Providing User.',
  },
  {
    type: 'sub',
    id: '12.22',
    text: 'Each Purchasing User acknowledges and agrees that, notwithstanding the fact that RYR is not a party to the agreement between you and the Providing User, RYR acts as the Providing User’s payment collection agent for the limited purpose of accepting payments from you on behalf of the Providing User.',
  },
  {
    type: 'sub',
    id: '12.23',
    text: 'If RYR is unable to collect any amounts you owe under these Terms of Service, RYR may engage in collection efforts to recover such amounts from you. You hereby explicitly agree that all communication in relation to amounts owed may be made by electronic mail or by phone, as provided to RYR and/or RYR by you. Such communication may be made by RYR, RYR, or by anyone on their behalf, including but not limited to a third party collection agent.',
  },

  {
    type: 'sub',
    id: '12.24',
    text: `${POLICY_COPY.paymentMethodsRule} By adding a Payment Method, including a card, Apple Pay or Google Pay, you authorize RYR, or third-party service providers acting on behalf of RYR, to charge it without you being present for the amounts described in Sections 8 and 12.17, including late return fees, late extension fees and extension costs. These charges are made automatically as described in Section 8.10.`,
  },

  { type: 'section', title: '13. — Taxes' },
  {
    type: 'sub',
    id: '13.1',
    text: 'As a Host you are solely responsible for determining your obligations to report, collect, remit or include in your Offering Fees any applicable taxes including retail sales tax, excise tax or income tax (“Taxes”).',
  },
  {
    type: 'sub',
    id: '13.2',
    text: 'Hosts acknowledge RYR may have a legal obligation to and in such circumstances shall be entitled to (a) collect necessary tax information from Hosts, including a Social Insurance Number or business number (and GST/HST registration where applicable), (b) withhold Taxes from payouts to Hosts, and/or (c) facilitate the collection and remittance of Taxes on behalf of Hosts. RYR may send Hosts and the Canada Revenue Agency a yearly summary of earnings. The details respecting the amount of any Taxes, if any, collected and remitted by RYR shall be provided to the Guest and Host in writing.',
  },
  {
    type: 'sub',
    id: '13.3',
    text: 'Guests and Hosts agree that we may seek additional amounts from you in the event that the Taxes collected and/or remitted are insufficient to fully discharge your obligations to the relevant taxing authority, and agree that your sole remedy for Taxes collected is a refund of Taxes collected by RYR from the applicable taxing authority in accordance with applicable laws, regulations and procedures governing that taxing authority.',
  },

  { type: 'section', title: '14. — Prohibited Activities' },
  {
    type: 'sub',
    id: '14.1',
    text: 'You are solely responsible for compliance with any and all laws, rules, regulations, and Tax obligations that may apply to your use of the RYR Platform. In connection with your use of the RYR Platform, you will not and will not assist or enable others to:',
  },
  {
    type: 'sub',
    id: '14.2',
    text: 'In addition to other prohibitions as set forth in the Terms of Service, you are prohibited from using the site or its content:',
    letters: [
      { mark: '(a)', text: 'for any unlawful purpose;' },
      {
        mark: '(b)',
        text: 'to solicit others to perform or participate in any unlawful acts;',
      },
      {
        mark: '(c)',
        text: 'to violate any international, federal, provincial or state regulations, rules, laws, or local ordinances;',
      },
      {
        mark: '(d)',
        text: 'to infringe upon or violate our intellectual property rights or the intellectual property rights of others;',
      },
      {
        mark: '(e)',
        text: 'to harass, abuse, insult, harm, defame, slander, disparage, intimidate, or discriminate based on gender, sexual orientation, religion, ethnicity, race, age, national origin, or disability;',
      },
      { mark: '(f)', text: 'to submit false or misleading information;' },
      {
        mark: '(g)',
        text: 'to upload or transmit viruses or any other type of malicious code that will or may be used in any way that will affect the functionality or operation of the RYR Platform or of any related website, other websites, or the internet;',
      },
      {
        mark: '(h)',
        text: 'copy, store or otherwise access or use any information, including personally identifiable information about any other User, contained on the RYR Platform in any way that is inconsistent with RYR’s Privacy Policy or these Terms or that otherwise violates the privacy rights of Users or third parties;',
      },
      {
        mark: '(i)',
        text: 'to spam, phish, pharm, pretext, spider, crawl, or scrape;',
      },
      { mark: '(j)', text: 'for any obscene or immoral purpose; or' },
      {
        mark: '(k)',
        text: 'to interfere with or circumvent the security features of the Service or any related website, other websites, or the Internet. We reserve the right to terminate your use of the Service or any related website for violating any of the prohibited uses.',
      },
      {
        mark: '(l)',
        text: 'use the RYR Platform in connection with the distribution of unsolicited commercial messages (“spam”);',
      },
      {
        mark: '(m)',
        text: 'offer, as an Host, any vehicle that you do not yourself own;',
      },
      {
        mark: '(n)',
        text: 'unless RYR explicitly permits otherwise, book any Offering if you will not actually be using the Host Services yourself;',
      },
      {
        mark: '(o)',
        text: 'contact another User for any purpose other than asking a question related to a your own booking, Offering, or the User’s use of the RYR Platform;',
      },
      {
        mark: '(p)',
        text: 'use the RYR Platform to request, make or accept a booking independent of the RYR Platform, to circumvent any RYR Fees or for any other reason;',
      },
      {
        mark: '(q)',
        text: 'request, accept or make any payment for Offering Fees outside of the RYR Platform. If you do so, you acknowledge and agree that you:',
        sub: [
          { mark: '(i)', text: 'would be in breach of these Terms;' },
          {
            mark: '(ii)',
            text: 'accept all risks and responsibility for such payment, and',
          },
          {
            mark: '(iii)',
            text: 'hold RYR harmless from any liability for such payment;',
          },
        ],
      },
      {
        mark: '(r)',
        text: 'attempt to decipher, decompile, disassemble or reverse engineer any of the software used to provide the RYR Platform;',
      },
      {
        mark: '(s)',
        text: 'take any action that damages or adversely affects, or could damage or adversely affect the performance or proper functioning of the RYR Platform;',
      },
      {
        mark: '(t)',
        text: 'violate or infringe anyone else’s rights or otherwise cause harm to anyone.',
      },
    ],
  },
  {
    type: 'sub',
    id: '14.3',
    text: 'You acknowledge that RYR has no obligation to monitor the access to or use of the RYR Platform by any User or to review, disable access to, or edit any User Content, but has the right to do so at the sole discretion of RYR. Users agree to cooperate with and assist RYR in good faith, and to provide RYR with such information and take such actions as may be reasonably requested by RYR with respect to any investigation undertaken by RYR or a representative of RYR regarding the use or abuse of the RYR Platform.',
  },
  {
    type: 'sub',
    id: '14.4',
    text: 'If you feel that any User you interact with, whether online or in person, is acting or has acted in violation the federal laws of Canada you should immediately report such person to the appropriate authorities and then to RYR, provided that your report will not obligate us to take any action beyond that required by law (if any) or cause us to incur any liability to you.',
  },

  { type: 'section', title: '15. — Term and Termination' },
  {
    type: 'sub',
    id: '15.1',
    text: 'The obligations and liabilities of the parties incurred prior to the termination date shall survive the termination of these Terms of Service and the relationship between the parties for all purposes.',
  },
  {
    type: 'sub',
    id: '15.2',
    text: 'These Terms of Service are effective unless and until terminated by either you or us. You may terminate these Terms of Service at any time by deleting your RYR Account as described in Section 15.3, or when you cease using the Site.',
  },
  {
    type: 'sub',
    id: '15.3',
    text: 'You may delete your RYR Account at any time from the RentYourRide mobile application (Profile → Delete account) or from the website under Contact information. For security, you must sign in again (using your password or Apple or Google, as applicable) before deletion starts. You are not required to call, email, or otherwise contact customer service to delete your account. Your Guest and Host profiles are part of the same RYR Account and are deleted together.',
  },
  {
    type: 'sub',
    id: '15.4',
    text: 'You may not delete your RYR Account while you have an active or upcoming trip (including pending booking requests, confirmed trips, trips in progress, trip extensions, or checkout pending) as a Guest or as a Host, or while you have an outstanding balance owed to RYR or another User. You must finish or cancel those trips and pay any outstanding balance before deletion can be started.',
  },
  {
    type: 'sub',
    id: '15.5',
    text: 'When you request deletion, we immediately deactivate your RYR Account. You will not be able to use the RYR Platform, and your listings will be unpublished. For 30 days after you request deletion, you may cancel the request by signing in again with the same credentials. Signing in during that period reactivates your account. After 30 days, we permanently delete your profile, listings, saved payment methods, and personal information. Past trip records needed by other Users (for example, the other party to a completed booking) may be retained without your personal details. Amounts you owe, and our rights to collect them, survive deletion. Reviews and other User Content already posted may remain on the RYR Platform in anonymized form.',
  },
  {
    type: 'sub',
    id: '15.6',
    text: 'If in our sole judgment you fail, or we suspect that you have failed, to comply with any term or provision of these Terms of Service, we also may terminate these Terms of Service and permanently suspend your RYR Account at any time without notice and you will remain liable for all amounts due up to and including the date of termination; and/or accordingly may deny you access to the RYR Platform (or any part thereof).',
  },
  {
    type: 'sub',
    id: '15.7',
    text: 'RYR may take the following steps in the event a User breaches these Terms of Services or where RYR otherwise determines in its sole discretion that such action is reasonably necessary to protect the personal safety or property of RYR, its Users, third parties, the RYR Platform, or to prevent fraud or other illegal activity:',
    letters: [
      {
        mark: '(a)',
        text: 'refuse to post, delete or delay any Offerings, Ratings, Reviews, or other User Content;',
      },
      { mark: '(b)', text: 'cancel any requested or confirmed bookings;' },
      {
        mark: '(c)',
        text: 'limit your access to or use of the RYR Platform;',
      },
      {
        mark: '(d)',
        text: 'temporarily or permanently suspend your RYR Account;',
      },
    ],
  },
  {
    type: 'sub',
    id: '15.8',
    text: 'If we take any of the measures described above (a) we may refund your Guests in full for any and all confirmed bookings that have been cancelled, and (b) you will not be entitled to any compensation for pending or confirmed bookings that were cancelled.',
  },
  {
    type: 'sub',
    id: '15.9',
    text: 'If your access to or use of the RYR Platform has been limited or your RYR Account has been temporarily or permanently suspended or these Terms of Service have been terminated by us, you may not register a new RYR Account or access and use the RYR Platform through an RYR Account of another User.',
  },

  { type: 'section', title: '16. — Modification to Terms of Service' },
  {
    type: 'sub',
    id: '16.1',
    text: 'You can review the most current version of the Terms of Service at any time at this page.',
  },
  {
    type: 'sub',
    id: '16.2',
    text: 'We reserve the right, at our sole discretion, to update, change or replace any part of these Terms of Service by posting updates and changes to our website. It is your responsibility to check our website periodically for changes. Your continued use of or access to our website or the RYR Platform following the posting of any changes to these Terms of Service constitutes acceptance of those changes.',
  },

  { type: 'section', title: '17. — Disclaimers, Assumption of Risk and No Warranties' },
  {
    type: 'sub',
    id: '17.1',
    text: 'If you choose to use the RYR Platform or the Hosts Services, you do so voluntarily and at your sole risk. The RYR Platform and Collective Content are provided “as is”, without any express or implied warranties of any kind.',
  },
  {
    type: 'sub',
    id: '17.2',
    text: 'You acknowledge and agree that you have had whatever opportunity you deem necessary to investigate the Host, the Host Services, laws, rules, or regulations that may be applicable to your Offerings and/or Host Services you are receiving and that you are not relying upon any statement of law or fact made by RYR relating to an Offering.',
  },
  {
    type: 'sub',
    id: '17.3',
    text: 'If we choose to conduct identity verification or obtain any information contemplated in Section 3.5 of these Terms of Service on any User, to the extent permitted by applicable law, we disclaim any warranties of any kind, either express or implied, in relation thereto and the User agrees that they may not rely on RYR to identify or warn of any prior misconduct by a User, including by conducting such checks.',
  },
  {
    type: 'sub',
    id: '17.4',
    text: 'You acknowledge and agree that some the operating of a vehicle carries inherent risk, and by participating in those Host Services, you choose to assume those risks voluntarily. For example, the use and operation of a vehicle carries the risk of damage to personal property, bodily injury, disability, or death, and you freely and willfully assume those risks by choosing to use and/or offer those Host Services. You assume full responsibility for the choices you make before, during and after your participation in an Host Service. If you allow access to or use of the Host Services to any other person such as a passenger, you are solely responsible for the acts and omissions of that individual throughout the duration of your Hosts Services and to the maximum extent permitted by law, you agree to release and hold harmless RYR from all liabilities and claims that arise in any way from any injury, death, loss or harm that occurs to you or your invitees or any other person during the Host Service or in any way related to your use of the Host Services.',
  },
  {
    type: 'sub',
    id: '17.5',
    text: 'To the extent permitted by law, any condition or warranty which would otherwise be implied into these Terms of Service, is hereby excluded. Where legislation implies any condition or warranty, and that legislation prohibits us from excluding or modifying the application of, or our liability under, any such condition or warranty, that condition or warranty will be deemed included but our liability will be limited in accordance with Section 16.7 of these Terms of Service.',
  },
  {
    type: 'sub',
    id: '17.6',
    text: 'Notwithstanding RYR’s appointment as the limited payment collection agent of Offering Users for the purposes of accepting payments from Accepting Users through the RYR Platform, RYR explicitly disclaims all liability for any act or omission of any User or other third party. RYR does not have any duties or obligations as agent for each Offering User except to the extent expressly set forth in these Terms of Service, and any additional duties or obligations as may be implied by law are expressly excluded.',
  },
  {
    type: 'sub',
    id: '17.7',
    text: 'IN NO CASE SHALL RYR, OUR DIRECTORS, OFFICERS, EMPLOYEES, AFFILIATES, AGENTS, CONTRACTORS, INTERNS, SUPPLIERS, SERVICE PROVIDERS OR LICENSORS BE LIABLE FOR ANY INJURY, LOSS, CLAIM, OR ANY DIRECT, INDIRECT, INCIDENTAL, PUNITIVE, SPECIAL, OR CONSEQUENTIAL DAMAGES OF ANY KIND, INCLUDING, WITHOUT LIMITATION ANY LOST PROFITS, LOST REVENUE, LOST SAVINGS, LOSS OF DATA, REPLACEMENT COSTS, OR ANY SIMILAR DAMAGES, WHETHER BASED IN CONTRACT, TORT (INCLUDING NEGLIGENCE), STRICT LIABILITY OR OTHERWISE, ARISING FROM YOUR USE OF ANY OF THE RYR PLATFORM OR ANY HOST SERVICES PROCURED BY THE USERS IN USING THE RYR PLATFORM, OR FOR ANY OTHER CLAIM RELATED IN ANY WAY TO YOUR USE OF THE RYR PLATFORM OR ANY PRODUCT OR SERVICE, INCLUDING, BUT NOT LIMITED TO, ANY ERRORS OR OMISSIONS IN ANY CONTENT, OR ANY LOSS OR DAMAGE OF ANY KIND INCURRED AS A RESULT OF THE USE OF THE RYR PLATFORM OR ANY CONTENT (OR OFFERINGS) POSTED, TRANSMITTED, OR OTHERWISE MADE AVAILABLE VIA THE RYR PLATFORM, EVEN IF ADVISED OF THEIR POSSIBILITY.',
  },
  {
    type: 'sub',
    id: '17.8',
    text: 'You agree to release, indemnify, defend (at the option of RYR) and hold RYR its officers, directors, employees and agents, harmless from and against any claims, liabilities, damages, losses, and expenses, including, without limitation, legal fees on a solicitor and client basis, accounting fees, arising out of or in any way connected with:',
    letters: [
      { mark: '(a)', text: 'your breach of these Terms of Service;' },
      { mark: '(b)', text: 'your improper use of the RYR Platform;' },
      {
        mark: '(c)',
        text: 'your interaction with any User, use of a vehicle or Host Services, including without limitation any injuries, losses or damages (whether compensatory, direct, incidental, consequential or otherwise) of any kind arising in connection with or as a result of such use,',
      },
      {
        mark: '(d)',
        text: 'RYR’s collection and remittance of any Taxes; and',
      },
      {
        mark: '(e)',
        text: 'your breach of any law, regulation or third party right.',
      },
    ],
  },

  { type: 'section', title: '18. — General Terms' },
  {
    type: 'sub',
    id: '18.1',
    text: 'The Agreement shall be governed by, and construed in accordance with, the laws of Canada. Users and RYR submit to the exclusive jurisdiction of the courts of Manitoba to resolve any dispute arising out of the Agreement or out of use of the Site or the RYR Platform.',
  },
  {
    type: 'sub',
    id: '18.2',
    text: 'These Terms of Service constitute the entire agreement between you and RYR with respect to the subject matter addressed herein, and governs your use of the Site, superseding any prior agreements. The failure of RYR to exercise any right or provision of these Terms of Service shall not constitute a waiver of such right or provision. If any provision of these Terms of Service is found by a court of competent jurisdiction to be invalid, the parties nevertheless agree the other provisions of these Terms of Service remain in full force and effect. The section headings used in this Agreement are for convenience only and have no legal effect.',
  },

  {
    type: 'acceptance',
    text: 'I HAVE READ THIS AGREEMENT AND AGREE TO ALL THE PROVISIONS CONTAINED THEREIN. I UNDERSTAND THAT BY USING THE RYR PLATFORM, I HAVE INDICATED MY ACCEPTANCE TO THIS AGREEMENT. I WARRANT THAT MY USAGE OF THE SITE AND THE RYR PLATFORM SHALL CONFORM TO AND COMPLY WITH THE TERMS OF THIS AGREEMENT, AND TO ANY APPLICABLE LAWS AND REGULATIONS.',
  },
];
